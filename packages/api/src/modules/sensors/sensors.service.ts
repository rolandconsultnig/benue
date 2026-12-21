import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { RegisterSensorDto, SensorEventDto } from './sensors.dto';

const HEARTBEAT_TIMEOUT_MS = 10 * 60 * 1000;

@Injectable()
export class SensorsService {
  constructor(private readonly prisma: PrismaService) {}

  async register(dto: RegisterSensorDto) {
    const ward = dto.wardId
      ? await this.prisma.ward.findFirst({ where: { id: dto.wardId, lgaId: dto.lgaId } })
      : null;
    if (dto.wardId && !ward) throw new BadRequestException('Ward does not belong to the selected LGA');
    if (!(await this.prisma.lga.findUnique({ where: { id: dto.lgaId } }))) {
      throw new BadRequestException('LGA not found');
    }
    const node = await this.prisma.sensorNode.upsert({
      where: { externalId: dto.externalId },
      update: {
        name: dto.name,
        type: dto.type as any,
        lgaId: dto.lgaId,
        wardId: dto.wardId ?? null,
        manufacturer: dto.manufacturer,
        firmware: dto.firmware,
        streamUrl: dto.streamUrl,
        metadata: dto.metadata as any,
      },
      create: {
        externalId: dto.externalId,
        name: dto.name,
        type: dto.type as any,
        lgaId: dto.lgaId,
        wardId: dto.wardId ?? null,
        manufacturer: dto.manufacturer,
        firmware: dto.firmware,
        streamUrl: dto.streamUrl,
        metadata: dto.metadata as any,
        status: 'OFFLINE',
      },
    });
    if (dto.geo) await this.prisma.setGeo('SensorNode', node.id, 'geo', dto.geo.lng, dto.geo.lat);
    return this.findOne(node.id);
  }

  async findAll(type?: string, lgaId?: string) {
    const nodes = await this.prisma.sensorNode.findMany({
      where: { type: type as any, lgaId },
      include: {
        lga: { select: { name: true } },
        ward: { select: { name: true } },
        events: { orderBy: { observedAt: 'desc' }, take: 30 },
      },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
    return Promise.all(nodes.map((node) => this.serialize(node)));
  }

  async findOne(id: string) {
    const node = await this.prisma.sensorNode.findUnique({
      where: { id },
      include: {
        lga: { select: { name: true } },
        ward: { select: { name: true } },
        events: { orderBy: { observedAt: 'desc' }, take: 100 },
      },
    });
    if (!node) throw new NotFoundException('Sensor node not found');
    return this.serialize(node);
  }

  async events(id: string, limit = 100) {
    await this.findNodeById(id);
    return this.prisma.sensorEvent.findMany({
      where: { nodeId: id },
      orderBy: { observedAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
    });
  }

  async heartbeat(externalId: string, dto: { status?: string; metadata?: Record<string, unknown> }) {
    const node = await this.findNodeByExternalId(externalId);
    await this.prisma.sensorNode.update({
      where: { id: node.id },
      data: {
        status: (dto.status ?? 'ONLINE') as any,
        metadata: dto.metadata as any,
        lastHeartbeatAt: new Date(),
      },
    });
    return this.findOne(node.id);
  }

  async ingest(externalId: string, dto: SensorEventDto) {
    const node = await this.findNodeByExternalId(externalId);
    const observedAt = dto.observedAt ? new Date(dto.observedAt) : new Date();
    if (observedAt > new Date(Date.now() + 60_000)) {
      throw new BadRequestException('observedAt cannot be in the future');
    }
    const event = await this.prisma.sensorEvent.upsert({
      where: { externalId: dto.externalId ?? `__new_${node.id}` },
      update: {},
      create: {
        nodeId: node.id,
        externalId: dto.externalId ?? null,
        eventType: dto.eventType,
        severity: (dto.severity ?? 'INFO') as any,
        summary: dto.summary,
        reading: dto.reading as any,
        observedAt,
      },
    });
    await this.prisma.sensorNode.update({
      where: { id: node.id },
      data: {
        status: (dto.status ?? 'ONLINE') as any,
        lastHeartbeatAt: new Date(),
        lastReadingAt: observedAt,
      },
    });
    return event;
  }

  private findNodeById(id: string) {
    return this.prisma.sensorNode.findUnique({ where: { id } }).then((node) => {
      if (!node) throw new NotFoundException('Sensor node not found');
      return node;
    });
  }

  private findNodeByExternalId(externalId: string) {
    return this.prisma.sensorNode.findUnique({ where: { externalId } }).then((node) => {
      if (!node) throw new NotFoundException('Sensor is not registered');
      return node;
    });
  }

  private async serialize(node: any) {
    const geo = await this.prisma.getGeo('SensorNode', node.id, 'geo');
    const heartbeatFresh = node.lastHeartbeatAt
      && Date.now() - new Date(node.lastHeartbeatAt).getTime() <= HEARTBEAT_TIMEOUT_MS;
    const status = !heartbeatFresh && node.status !== 'MAINTENANCE' ? 'OFFLINE' : node.status;
    return {
      id: node.id,
      externalId: node.externalId,
      name: node.name,
      type: node.type,
      status,
      lgaId: node.lgaId,
      lgaName: node.lga?.name ?? '',
      wardId: node.wardId,
      wardName: node.ward?.name ?? null,
      geo,
      lastHeartbeatAt: node.lastHeartbeatAt,
      lastReadingAt: node.lastReadingAt,
      metadata: node.metadata ?? null,
      events: (node.events ?? []).map((event: any) => ({
        id: event.id,
        nodeId: event.nodeId,
        eventType: event.eventType,
        severity: event.severity,
        summary: event.summary,
        reading: event.reading ?? null,
        observedAt: event.observedAt,
      })),
    };
  }
}
