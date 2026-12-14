BEGIN;

-- DropForeignKey
ALTER TABLE "points" DROP CONSTRAINT "points_markedByUserId_fkey";

-- AlterTable
ALTER TABLE "players" ADD COLUMN     "athleteId" TEXT;

-- AlterTable
ALTER TABLE "film_sessions" ADD COLUMN     "attendanceRecorded" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "points" ADD COLUMN     "assisterId" TEXT,
ADD COLUMN     "scorerId" TEXT;

-- CreateTable
CREATE TABLE "athletes" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "athletes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "sessionId" TEXT NOT NULL,
    "athleteId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("sessionId","athleteId")
);

-- Keep roster IDs stable. Never assume equal names across teams are one person.
INSERT INTO athletes (id, name) SELECT id, name FROM players;
UPDATE players SET "athleteId" = id;
ALTER TABLE players ALTER COLUMN "athleteId" SET NOT NULL;

-- Original names are immutable evidence for ambiguous or retired roster entries.
WITH roster AS (
  SELECT "teamId", lower(trim(name)) AS name, min(id) AS id
  FROM players
  WHERE trim(name) <> ''
  GROUP BY "teamId", lower(trim(name)) HAVING count(*) = 1
), sides AS (
  SELECT p.id, p."scorerName", p."assisterName", p."teamId" AS recorded,
    CASE p."teamIdentifier" WHEN 'A' THEN s."teamAId" WHEN 'B' THEN s."teamBId" END AS team
  FROM points p JOIN film_sessions s ON s.id = p."sessionId"
)
UPDATE points p SET "scorerId" = g.id, "assisterId" = a.id
FROM sides x
LEFT JOIN roster g ON g."teamId" = x.team AND g.name = lower(trim(x."scorerName"))
LEFT JOIN roster a ON a."teamId" = x.team AND a.name = lower(trim(x."assisterName"))
  AND a.name <> 'unassisted'
WHERE p.id = x.id AND (x.recorded IS NULL OR x.recorded = x.team);

-- CreateIndex
CREATE UNIQUE INDEX "players_teamId_athleteId_key" ON "players"("teamId", "athleteId");

-- CreateIndex
CREATE INDEX "points_sessionId_teamIdentifier_timestamp_idx" ON "points"("sessionId", "teamIdentifier", "timestamp");

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "film_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "players" ADD CONSTRAINT "players_athleteId_fkey" FOREIGN KEY ("athleteId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "points" ADD CONSTRAINT "points_scorerId_fkey" FOREIGN KEY ("scorerId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "points" ADD CONSTRAINT "points_assisterId_fkey" FOREIGN KEY ("assisterId") REFERENCES "athletes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "points" ADD CONSTRAINT "points_markedByUserId_fkey" FOREIGN KEY ("markedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
