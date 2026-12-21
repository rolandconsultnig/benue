-- Allocate incident reference numbers atomically; deletions and concurrent reports cannot reuse them.
CREATE TABLE "IncidentReferenceCounter" (
    "year" INTEGER NOT NULL,
    "nextNumber" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "IncidentReferenceCounter_pkey" PRIMARY KEY ("year")
);

INSERT INTO "IncidentReferenceCounter" ("year", "nextNumber")
SELECT
    SPLIT_PART("reference", '-', 2)::INTEGER AS "year",
    MAX(SPLIT_PART("reference", '-', 3)::INTEGER) + 1 AS "nextNumber"
FROM "Incident"
WHERE "reference" ~ '^CEW-[0-9]{4}-[0-9]{5}$'
GROUP BY SPLIT_PART("reference", '-', 2)::INTEGER
ON CONFLICT ("year") DO NOTHING;
