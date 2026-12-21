/** Live security regression check. Uses an isolated API and removes its test data. */
import * as dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });
dotenv.config({ path: '.env' });

import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const api = process.env.VERIFY_API_URL || 'http://localhost:4010';
const channelKey = process.env.CHANNEL_API_KEY;
assert(channelKey && channelKey.length >= 24, 'CHANNEL_API_KEY is required for the live security check');
const prisma = new PrismaClient();
const suffix = `${Date.now()}`;
const username = `security.audit.${suffix}`;
const phone = `+23479${suffix.slice(-8)}`;
const temporaryPassword = `Temp${randomBytes(12).toString('base64url')}A1`;
const newPassword = `Private${randomBytes(12).toString('base64url')}B2`;
let userId = '';
const incidentIds: string[] = [];
let passed = 0;

async function request(path: string, options: RequestInit = {}) {
  return fetch(`${api}${path}`, options);
}

function jsonRequest(path: string, body: unknown, token?: string, channel?: string) {
  return request(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(channel ? { 'x-channel-key': channel } : {}),
    },
    body: JSON.stringify(body),
  });
}

function ok(name: string) {
  passed++;
  console.log(`PASS ${name}`);
}

async function main() {
try {
  const health = await request('/api/health');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).info.database.status, 'up');
  ok('database-backed readiness');

  const ward = await prisma.ward.findFirstOrThrow({ select: { id: true, lgaId: true } });
  const publicBody = { category: 'SUSPICIOUS_GATHERING', description: 'Security regression public report', lgaId: ward.lgaId, wardId: ward.id };

  const injected = await jsonRequest('/api/channels/public/incident', { ...publicBody, channel: 'PANIC', priorityHint: 'P1' });
  assert.equal(injected.status, 400);
  ok('public channel and priority injection rejected');

  const publicResponse = await jsonRequest('/api/channels/public/incident', publicBody);
  assert.equal(publicResponse.status, 201);
  const publicIncident = await publicResponse.json();
  incidentIds.push(publicIncident.id);
  assert.equal(publicIncident.channel, 'APP');
  assert.equal(publicIncident.status, 'PENDING');
  ok('public report forced to untrusted APP triage');

  const tracked = await request(`/api/channels/incidents/${publicIncident.reference}/status`);
  const trackedBody = await tracked.json();
  assert.equal(tracked.status, 200);
  assert(!('description' in trackedBody) && !('geo' in trackedBody));
  ok('public tracking excludes sensitive report details');

  const noKey = await jsonRequest('/api/channels/incident', { ...publicBody, channel: 'PANIC', priorityHint: 'P4' });
  const wrongKey = await jsonRequest('/api/channels/incident', { ...publicBody, channel: 'PANIC', priorityHint: 'P4' }, undefined, 'incorrect-key');
  assert.equal(noKey.status, 401);
  assert.equal(wrongKey.status, 401);
  ok('trusted channel rejects missing and incorrect keys');

  const panicResponse = await jsonRequest('/api/channels/incident', { ...publicBody, channel: 'PANIC', priorityHint: 'P4' }, undefined, channelKey);
  assert.equal(panicResponse.status, 201);
  const panic = await panicResponse.json();
  incidentIds.push(panic.id);
  assert.equal(panic.priority, 'P1');
  assert.equal(panic.status, 'IN_TRIAGE');
  ok('authenticated PANIC is forced to P1');

  const passwordHash = await bcrypt.hash(temporaryPassword, 12);
  const user = await prisma.user.create({
    data: { username, phone, name: 'Security Audit Temporary User', passwordHash, role: Role.ADMIN, mustChangePassword: true },
  });
  userId = user.id;

  const loginResponse = await jsonRequest('/api/auth/login', { username, password: temporaryPassword });
  assert.equal(loginResponse.status, 200);
  const login = await loginResponse.json();
  assert.equal(login.user.mustChangePassword, true);
  const oldRefresh = login.refreshToken;

  const blocked = await request('/api/users', { headers: { Authorization: `Bearer ${login.accessToken}` } });
  assert.equal(blocked.status, 403);
  assert.equal((await blocked.json()).code, 'PASSWORD_CHANGE_REQUIRED');
  ok('temporary password blocks operational API access');

  const changedResponse = await jsonRequest('/api/auth/change-password', { currentPassword: temporaryPassword, newPassword }, login.accessToken);
  assert.equal(changedResponse.status, 200);
  const changed = await changedResponse.json();
  assert.equal(changed.user.mustChangePassword, false);
  ok('password change rotates the session and clears the restriction');

  const revokedRefresh = await jsonRequest('/api/auth/refresh', { refreshToken: oldRefresh });
  assert.equal(revokedRefresh.status, 401);
  ok('password change revokes the previous refresh session');

  const rawStored = await prisma.refreshToken.findUnique({ where: { token: changed.refreshToken } });
  const digest = createHash('sha256').update(changed.refreshToken).digest('hex');
  const hashedStored = await prisma.refreshToken.findUnique({ where: { token: digest } });
  assert.equal(rawStored, null);
  assert(hashedStored && hashedStored.userId === userId);
  ok('only hashed refresh tokens are persisted');

  const refreshedResponse = await jsonRequest('/api/auth/refresh', { refreshToken: changed.refreshToken });
  assert.equal(refreshedResponse.status, 200);
  const refreshed = await refreshedResponse.json();
  const replay = await jsonRequest('/api/auth/refresh', { refreshToken: changed.refreshToken });
  assert.equal(replay.status, 401);
  ok('refresh-token rotation prevents replay');

  const allowed = await request('/api/users', { headers: { Authorization: `Bearer ${refreshed.accessToken}` } });
  assert.equal(allowed.status, 200);
  ok('changed password restores authorized API access');

  const createdResponse = await jsonRequest('/api/users', {
    username: `security.staff.${suffix}`,
    phone: `+23478${suffix.slice(-8)}`,
    name: 'Security Audit Staff',
    role: 'OPERATOR',
  }, refreshed.accessToken);
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert(created.temporaryPassword && !('password' in created));
  const staffLoginResponse = await jsonRequest('/api/auth/login', { username: `security.staff.${suffix}`, password: created.temporaryPassword });
  assert.equal(staffLoginResponse.status, 200);
  assert.equal((await staffLoginResponse.json()).user.mustChangePassword, true);
  ok('staff onboarding issues a unique one-time password');
  await prisma.user.delete({ where: { id: created.user.id } });

  console.log(`\n${passed} live security checks passed; test data removed.`);
} finally {
  if (incidentIds.length) await prisma.incident.deleteMany({ where: { id: { in: incidentIds } } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  await prisma.user.deleteMany({ where: { username: `security.staff.${suffix}` } });
  await prisma.$disconnect();
}
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
