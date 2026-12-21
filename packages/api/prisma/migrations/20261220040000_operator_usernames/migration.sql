-- Add optional usernames so citizens can continue to register with a phone only.
ALTER TABLE "User" ADD COLUMN "username" TEXT;

-- Assign stable login names to existing operator accounts without changing their passwords.
UPDATE "User"
SET "username" = CASE "phone"
  WHEN '+2348000000002' THEN 'blessing.cfp'
  WHEN '+2348000000003' THEN 'cyril.ops'
  WHEN '+2348000000004' THEN 'doris.intel'
  WHEN '+2348000000005' THEN 'enoch.command'
  WHEN '+2348000000006' THEN 'felix.admin'
  ELSE 'operator_' || RIGHT("id", 8)
END
WHERE "role" <> 'CITIZEN' AND "username" IS NULL;

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
