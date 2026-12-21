-- Preserve responder dispatch history while retaining one current assignment.
DROP INDEX IF EXISTS "Incident_assignedResponderId_key";
CREATE INDEX IF NOT EXISTS "Incident_assignedResponderId_idx" ON "Incident"("assignedResponderId");
