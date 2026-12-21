import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { ConfigService } from '@nestjs/config';
import { Server, Socket } from 'socket.io';
import { Capability, can, type Role } from '@cewers/shared';
import { PrismaService } from '../../prisma.service';
import { RealtimeEmitter } from './realtime.events';

interface SocketUser {
  id: string;
  role: Role;
  lgaId: string | null;
}

@WebSocketGateway({
  namespace: 'realtime',
  cors: { origin: (process.env.SOCKETIO_CORS_ORIGIN || 'http://localhost:5163').split(','), credentials: true },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect, RealtimeEmitter {
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly userSockets = new Map<string, Set<string>>();

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    // Authentication credentials belong in the Socket.IO auth payload, never in
    // query strings that may be retained by proxy or browser logs.
    const token = client.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      this.reject(client, 'Missing auth token');
      return;
    }

    try {
      const payload = this.decodeToken(token);
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, role: true, lgaId: true, isActive: true, mustChangePassword: true },
      });
      if (!user?.isActive) throw new Error('Account inactive or not found');
      if (user.mustChangePassword) {
        this.reject(client, 'Password change required');
        return;
      }

      const socketUser: SocketUser = { id: user.id, role: user.role as Role, lgaId: user.lgaId };
      client.data.user = socketUser;
      this.userSockets.set(user.id, (this.userSockets.get(user.id) ?? new Set()).add(client.id));
      this.broadcast('presence', { operatorId: user.id, online: true });
      this.logger.log(`Realtime client connected: ${user.id}`);
    } catch {
      this.reject(client, 'Invalid or expired token');
    }
  }

  handleDisconnect(client: Socket) {
    const user = client.data.user as SocketUser | undefined;
    if (!user) return;
    const sockets = this.userSockets.get(user.id);
    sockets?.delete(client.id);
    if (sockets && sockets.size === 0) {
      this.userSockets.delete(user.id);
      this.broadcast('presence', { operatorId: user.id, online: false });
    }
  }

  @SubscribeMessage('join:lga')
  async handleJoinLga(@ConnectedSocket() client: Socket, @MessageBody() data: { lgaId?: string }) {
    const user = client.data.user as SocketUser | undefined;
    const lgaId = typeof data?.lgaId === 'string' ? data.lgaId : '';
    if (!user || !can(user.role, Capability.VIEW_COP_MAP)) return this.rejectMessage(client, 'Map access is required');
    if (!can(user.role, Capability.VIEW_ALL_LGAS) && user.lgaId !== lgaId) {
      return this.rejectMessage(client, 'You cannot join this LGA room');
    }
    const lga = lgaId ? await this.prisma.lga.findUnique({ where: { id: lgaId }, select: { id: true } }) : null;
    if (!lga) return this.rejectMessage(client, 'Unknown LGA room');
    await client.join(`lga:${lga.id}`);
    client.emit('joined', { room: `lga:${lga.id}` });
  }

  @SubscribeMessage('join:situation-room')
  async handleJoinSituationRoom(@ConnectedSocket() client: Socket) {
    const user = client.data.user as SocketUser | undefined;
    if (!user || !can(user.role, Capability.VIEW_COP_MAP) || !can(user.role, Capability.VIEW_ALL_LGAS)) {
      return this.rejectMessage(client, 'Zone-wide situation-room access is required');
    }
    await client.join('situation-room');
    client.emit('joined', { room: 'situation-room' });
  }

  @SubscribeMessage('responder:position')
  async handleResponderPosition(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { responderId?: string; lng?: number; lat?: number },
  ) {
    const user = client.data.user as SocketUser | undefined;
    if (!user || !can(user.role, Capability.VIEW_COP_MAP)) return this.rejectMessage(client, 'Map access is required');
    if (
      typeof data?.responderId !== 'string' ||
      typeof data.lng !== 'number' || !Number.isFinite(data.lng) || data.lng < -180 || data.lng > 180 ||
      typeof data.lat !== 'number' || !Number.isFinite(data.lat) || data.lat < -90 || data.lat > 90
    ) {
      return this.rejectMessage(client, 'Invalid responder position');
    }

    const responder = await this.prisma.responder.findUnique({
      where: { id: data.responderId },
      select: { id: true, userId: true, lgaId: true },
    });
    if (!responder) return this.rejectMessage(client, 'Responder not found');
    if (responder.userId !== user.id && !can(user.role, Capability.MANAGE_RESPONDERS)) {
      return this.rejectMessage(client, 'You cannot update this responder');
    }

    await this.prisma.setGeo('Responder', responder.id, 'geo', data.lng, data.lat);
    const event = { type: 'responder.moved', responderId: responder.id, geo: { lng: data.lng, lat: data.lat } };
    this.broadcast('responder.moved', event);
    this.emit(`lga:${responder.lgaId}`, 'responder.moved', event);
  }

  emit(room: string, event: string, payload: unknown): void {
    this.server?.to(room).emit(event, payload);
  }

  /** Operational broadcasts are restricted to authorized zone-wide clients. */
  broadcast(event: string, payload: unknown): void {
    this.server?.to('situation-room').emit(event, payload);
  }

  private decodeToken(token: string): { sub: string; role: string } {
    const jwt = require('jsonwebtoken');
    const secret = this.config.get<string>('JWT_ACCESS_SECRET', 'dev_access_secret_change_me');
    const payload = jwt.verify(token, secret) as { sub?: string; role?: string };
    if (!payload.sub || !payload.role) throw new Error('Invalid token payload');
    return { sub: payload.sub, role: payload.role };
  }

  private reject(client: Socket, message: string) {
    client.emit('error', { message });
    client.disconnect(true);
  }

  private rejectMessage(client: Socket, message: string) {
    client.emit('error', { message });
  }
}
