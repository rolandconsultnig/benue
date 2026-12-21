-- Require operators to establish a private password and invalidate existing sessions.
ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
UPDATE "User" SET "mustChangePassword" = true WHERE "role" <> 'CITIZEN';
UPDATE "RefreshToken" SET "revokedAt" = now() WHERE "revokedAt" IS NULL;
