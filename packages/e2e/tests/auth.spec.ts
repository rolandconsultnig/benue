import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';

const apiRequire = createRequire(resolve(process.cwd(), '../packages/api/package.json'));
apiRequire('dotenv').config({ path: resolve(process.cwd(), '../../.env') });
const { PrismaClient } = apiRequire('@prisma/client');
const bcrypt = apiRequire('bcryptjs');
const prisma = new PrismaClient();

test.afterAll(async () => prisma.$disconnect());

test('Temporary operator password must be changed in the console', async ({ page }) => {
  const suffix = `${Date.now()}`;
  const username = `ui.security.${suffix}`;
  const temporaryPassword = `Temporary${randomBytes(8).toString('base64url')}A1`;
  const newPassword = `Private${randomBytes(8).toString('base64url')}B2`;
  let userId = '';

  try {
    const user = await prisma.user.create({
      data: {
        username,
        phone: `+23477${suffix.slice(-8)}`,
        name: 'Browser Security Audit',
        role: 'ADMIN',
        passwordHash: await bcrypt.hash(temporaryPassword, 12),
        mustChangePassword: true,
      },
    });
    userId = user.id;

    await page.goto('/login');
    await expect(page.getByRole('button', { name: /Demo duty/i })).toHaveCount(0);
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Passcode').fill(temporaryPassword);
    await page.getByRole('button', { name: /Sign in to the console/i }).click();
    await expect(page).toHaveURL(/\/change-password$/);

    await page.getByLabel('Current password').fill(temporaryPassword);
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm new password').fill(newPassword);
    await page.getByRole('button', { name: /Save new password/i }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole('heading', { name: /Active Tactical Response Board/i })).toBeVisible();
  } finally {
    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  }
});
