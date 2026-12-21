import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { Channel, Role } from '@cewers/shared';
import { sign } from 'jsonwebtoken';
import { ChannelsController } from '../src/modules/incidents/channels.controller';
import { RealtimeGateway } from '../src/modules/realtime/realtime.gateway';
import { validateEnvironment } from '../src/config/environment';

const channelKey = 'trusted-channel-key-that-is-long-enough-for-tests';

function productionEnvironment(overrides: Record<string, unknown> = {}) {
  return {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://user:password@postgres:5432/cewers',
    JWT_ACCESS_SECRET: 'a'.repeat(48),
    MEDIA_SIGNING_SECRET: 'b'.repeat(48),
    CHANNEL_API_KEY: 'c'.repeat(48),
    MINIO_ENDPOINT: 'minio',
    MINIO_ACCESS_KEY: 'cewers-prod-media',
    MINIO_SECRET_KEY: 'd'.repeat(48),
    MINIO_BUCKET: 'cewers-media',
    MINIO_PUBLIC_ENDPOINT: 'ops.example.org',
    PUBLIC_API_URL: 'https://ops.example.org/api',
    CORS_ORIGIN: 'https://ops.example.org',
    SOCKETIO_CORS_ORIGIN: 'https://ops.example.org',
    MEDIA_STORAGE_DRIVER: 'minio',
    ...overrides,
  };
}

describe('production environment validation', () => {
  it('accepts complete private HTTPS production configuration', () => {
    expect(validateEnvironment(productionEnvironment()).NODE_ENV).toBe('production');
  });

  it('rejects placeholder secrets, local media, and HTTP public URLs', () => {
    expect(() => validateEnvironment(productionEnvironment({ JWT_ACCESS_SECRET: 'change_me' }))).toThrow();
    expect(() => validateEnvironment(productionEnvironment({ MEDIA_STORAGE_DRIVER: 'local' }))).toThrow();
    expect(() => validateEnvironment(productionEnvironment({ PUBLIC_API_URL: 'http://ops.example.org/api' }))).toThrow();
  });
});

describe('incident channel trust boundaries', () => {
  const incidents = { report: vi.fn(async (value) => value) };

  beforeEach(() => incidents.report.mockClear());

  it('forces public reports to APP without a caller-controlled priority', async () => {
    const config = { get: vi.fn() };
    const controller = new ChannelsController(incidents as any, config as any);
    await controller.submitPublic({ category: 'ATTACK_IN_PROGRESS', description: 'Public report' } as any);
    expect(incidents.report).toHaveBeenCalledWith(expect.objectContaining({ channel: Channel.APP }));
    expect(incidents.report.mock.calls[0][0]).not.toHaveProperty('priorityHint');
  });

  it('fails closed when trusted-channel authentication is absent or wrong', async () => {
    const unconfigured = new ChannelsController(incidents as any, { get: vi.fn() } as any);
    await expect(unconfigured.submitTrusted({ channel: Channel.PANIC } as any)).rejects.toBeInstanceOf(ServiceUnavailableException);
    const configured = new ChannelsController(incidents as any, { get: vi.fn(() => channelKey) } as any);
    await expect(configured.submitTrusted({ channel: Channel.PANIC } as any, 'wrong')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(incidents.report).not.toHaveBeenCalled();
  });

  it('accepts only the configured trusted channel key', async () => {
    const controller = new ChannelsController(incidents as any, { get: vi.fn(() => channelKey) } as any);
    await controller.submitTrusted({ channel: Channel.USSD, category: 'KIDNAPPING', description: 'Trusted report' } as any, channelKey);
    expect(incidents.report).toHaveBeenCalledWith(expect.objectContaining({ channel: Channel.USSD }));
  });
});

describe('realtime authorization', () => {
  const secret = 'realtime-test-secret-that-is-long-enough';
  const prisma = {
    user: { findUnique: vi.fn() },
    lga: { findUnique: vi.fn() },
    responder: { findUnique: vi.fn() },
    setGeo: vi.fn(),
  };
  const config = { get: vi.fn(() => secret) };

  beforeEach(() => vi.clearAllMocks());

  function socket(role: Role, lgaId: string | null = null) {
    const token = sign({ sub: 'user-1', role }, secret);
    return {
      id: 'socket-1',
      handshake: { auth: { token } },
      data: {},
      emit: vi.fn(),
      disconnect: vi.fn(),
      join: vi.fn(async () => undefined),
    };
  }

  it('rejects deactivated users during socket authentication', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', role: Role.ADMIN, isActive: false, mustChangePassword: false });
    const gateway = new RealtimeGateway(config as any, prisma as any);
    const client = socket(Role.ADMIN);
    await gateway.handleConnection(client as any);
    expect(client.disconnect).toHaveBeenCalledWith(true);
  });

  it('denies citizens access to the situation room', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', role: Role.CITIZEN, isActive: true, mustChangePassword: false });
    const gateway = new RealtimeGateway(config as any, prisma as any);
    const client = socket(Role.CITIZEN);
    await gateway.handleConnection(client as any);
    await gateway.handleJoinSituationRoom(client as any);
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledWith('error', expect.objectContaining({ message: expect.any(String) }));
  });

  it('allows an assigned operator into their own LGA but not another', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', role: Role.OPERATOR, lgaId: 'lga-a', isActive: true, mustChangePassword: false });
    prisma.lga.findUnique.mockResolvedValue({ id: 'lga-a' });
    const gateway = new RealtimeGateway(config as any, prisma as any);
    const client = socket(Role.OPERATOR, 'lga-a');
    await gateway.handleConnection(client as any);
    await gateway.handleJoinLga(client as any, { lgaId: 'lga-b' });
    expect(client.join).not.toHaveBeenCalled();
    await gateway.handleJoinLga(client as any, { lgaId: 'lga-a' });
    expect(client.join).toHaveBeenCalledWith('lga:lga-a');
  });

  it('rejects unowned responder updates without persisting coordinates', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', role: Role.OPERATOR, lgaId: 'lga-a', isActive: true, mustChangePassword: false });
    prisma.responder.findUnique.mockResolvedValue({ id: 'responder-1', userId: 'another-user', lgaId: 'lga-a' });
    const gateway = new RealtimeGateway(config as any, prisma as any);
    const client = socket(Role.OPERATOR, 'lga-a');
    await gateway.handleConnection(client as any);
    await gateway.handleResponderPosition(client as any, { responderId: 'responder-1', lng: 7.7, lat: 8.1 });
    expect(prisma.setGeo).not.toHaveBeenCalled();
  });
});
