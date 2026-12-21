import { createClient } from 'redis';
import type { UssdSession } from './menus.js';

const SESSION_TTL_SECONDS = 5 * 60;

export interface UssdSessionStore {
  get(sessionId: string, phoneNumber: string): Promise<UssdSession>;
  save(session: UssdSession): Promise<void>;
  delete(sessionId: string): Promise<void>;
}

function newSession(sessionId: string, phoneNumber: string): UssdSession {
  return { sessionId, phoneNumber, step: 'language' };
}

/** Development-only store with TTL and phone-to-session binding. */
export class MemoryUssdSessionStore implements UssdSessionStore {
  private readonly sessions = new Map<string, { session: UssdSession; expiresAt: number }>();

  async get(sessionId: string, phoneNumber: string): Promise<UssdSession> {
    const existing = this.sessions.get(sessionId);
    if (!existing || existing.expiresAt <= Date.now() || existing.session.phoneNumber !== phoneNumber) {
      const session = newSession(sessionId, phoneNumber);
      this.sessions.set(sessionId, { session, expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000 });
      return session;
    }
    return existing.session;
  }

  async save(session: UssdSession): Promise<void> {
    this.sessions.set(session.sessionId, { session, expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000 });
  }

  async delete(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
  }
}

export class RedisUssdSessionStore implements UssdSessionStore {
  private constructor(private readonly client: ReturnType<typeof createClient>) {}

  static async connect(url: string): Promise<RedisUssdSessionStore> {
    const client = createClient({ url });
    client.on('error', (error) => console.error('[REDIS] Session store error:', error.message));
    await client.connect();
    return new RedisUssdSessionStore(client);
  }

  async get(sessionId: string, phoneNumber: string): Promise<UssdSession> {
    const key = this.key(sessionId);
    const raw = await this.client.get(key);
    if (raw) {
      try {
        const session = JSON.parse(raw) as UssdSession;
        if (session.phoneNumber === phoneNumber) return session;
      } catch {
        // Replace malformed or legacy state with a fresh session.
      }
    }
    return newSession(sessionId, phoneNumber);
  }

  async save(session: UssdSession): Promise<void> {
    await this.client.set(this.key(session.sessionId), JSON.stringify(session), { EX: SESSION_TTL_SECONDS });
  }

  async delete(sessionId: string): Promise<void> {
    await this.client.del(this.key(sessionId));
  }

  private key(sessionId: string): string {
    return `cewers:ussd:${sessionId}`;
  }
}

export async function createSessionStore(): Promise<UssdSessionStore> {
  const redisUrl = process.env.REDIS_URL;
  if (redisUrl) return RedisUssdSessionStore.connect(redisUrl);
  if (process.env.NODE_ENV === 'production') throw new Error('REDIS_URL is required for production USSD sessions');
  console.warn('[USSD] Using expiring in-memory sessions for local development only');
  return new MemoryUssdSessionStore();
}
