CREATE TYPE "SensorType" AS ENUM ('DRONE', 'CAMERA', 'TRESPASS', 'GUNSHOT', 'METAL');
CREATE TYPE "SensorStatus" AS ENUM ('ONLINE', 'DEGRADED', 'OFFLINE', 'MAINTENANCE');
CREATE TYPE "SensorSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');
CREATE TYPE "PlaybookStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');

CREATE TABLE "SensorNode" (
  "id" TEXT NOT NULL,
  "externalId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" "SensorType" NOT NULL,
  "status" "SensorStatus" NOT NULL DEFAULT 'OFFLINE',
  "manufacturer" TEXT,
  "firmware" TEXT,
  "lgaId" TEXT NOT NULL,
  "wardId" TEXT,
  "geo" geography(Point,4326),
  "streamUrl" TEXT,
  "metadata" JSONB,
  "lastHeartbeatAt" TIMESTAMP(3),
  "lastReadingAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SensorNode_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SensorEvent" (
  "id" TEXT NOT NULL,
  "nodeId" TEXT NOT NULL,
  "externalId" TEXT,
  "eventType" TEXT NOT NULL,
  "severity" "SensorSeverity" NOT NULL DEFAULT 'INFO',
  "summary" TEXT NOT NULL,
  "reading" JSONB,
  "observedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SensorEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlaybookExecution" (
  "id" TEXT NOT NULL,
  "incidentId" TEXT NOT NULL,
  "sopCode" TEXT NOT NULL,
  "status" "PlaybookStatus" NOT NULL DEFAULT 'ACTIVE',
  "currentStep" INTEGER NOT NULL DEFAULT 0,
  "stepStates" JSONB NOT NULL DEFAULT '[]',
  "startedById" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlaybookExecution_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SensorNode_externalId_key" ON "SensorNode"("externalId");
CREATE INDEX "SensorNode_type_status_idx" ON "SensorNode"("type", "status");
CREATE INDEX "SensorNode_lgaId_idx" ON "SensorNode"("lgaId");
CREATE INDEX "SensorNode_wardId_idx" ON "SensorNode"("wardId");
CREATE UNIQUE INDEX "SensorEvent_externalId_key" ON "SensorEvent"("externalId");
CREATE INDEX "SensorEvent_nodeId_observedAt_idx" ON "SensorEvent"("nodeId", "observedAt");
CREATE INDEX "SensorEvent_severity_observedAt_idx" ON "SensorEvent"("severity", "observedAt");
CREATE UNIQUE INDEX "PlaybookExecution_incidentId_sopCode_key" ON "PlaybookExecution"("incidentId", "sopCode");
CREATE INDEX "PlaybookExecution_status_updatedAt_idx" ON "PlaybookExecution"("status", "updatedAt");

ALTER TABLE "SensorNode" ADD CONSTRAINT "SensorNode_lgaId_fkey" FOREIGN KEY ("lgaId") REFERENCES "Lga"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SensorNode" ADD CONSTRAINT "SensorNode_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SensorEvent" ADD CONSTRAINT "SensorEvent_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "SensorNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaybookExecution" ADD CONSTRAINT "PlaybookExecution_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaybookExecution" ADD CONSTRAINT "PlaybookExecution_sopCode_fkey" FOREIGN KEY ("sopCode") REFERENCES "Sop"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlaybookExecution" ADD CONSTRAINT "PlaybookExecution_startedById_fkey" FOREIGN KEY ("startedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
