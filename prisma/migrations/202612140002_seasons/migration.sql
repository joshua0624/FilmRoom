BEGIN;
-- AlterTable
ALTER TABLE "users" ADD COLUMN     "rosterId" TEXT;

-- AlterTable
ALTER TABLE "teams" ADD COLUMN     "seasonId" TEXT;

-- AlterTable
ALTER TABLE "film_sessions" ADD COLUMN     "seasonId" TEXT;

-- AlterTable
ALTER TABLE "points" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "active_viewers" ADD COLUMN     "lastScoredAt" TIMESTAMP(3),
ADD COLUMN     "socketId" TEXT;

-- CreateTable
CREATE TABLE "seasons" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "invite" TEXT NOT NULL,

    CONSTRAINT "seasons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "point_revisions" (
    "id" TEXT NOT NULL,
    "pointId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "point_revisions_pkey" PRIMARY KEY ("id")
);

-- Existing games and teams stay together. A new season starts only on admin action.
INSERT INTO seasons (id, name, "leagueId", invite)
SELECT 'legacy-' || id, '2025–26', id, gen_random_uuid()::text FROM leagues;
UPDATE teams SET "seasonId" = 'legacy-' || "leagueId";
UPDATE film_sessions SET "seasonId" = 'legacy-' || "leagueId";
ALTER TABLE teams ALTER COLUMN "seasonId" SET NOT NULL;
ALTER TABLE film_sessions ALTER COLUMN "seasonId" SET NOT NULL;

-- First known state, not necessarily the original unedited submission.
INSERT INTO point_revisions (id, "pointId", "actorId", action, version, "createdAt", "after")
SELECT 'baseline-' || id, id, "markedByUserId", 'baseline', 0, "createdAt",
  jsonb_build_object('teamIdentifier',"teamIdentifier",'teamId',"teamId",'timestamp',timestamp,
    'scorerName',"scorerName",'scorerId',"scorerId",'assisterName',"assisterName",
    'assisterId',"assisterId",'notes',notes)
FROM points;

-- CreateIndex
CREATE UNIQUE INDEX "seasons_invite_key" ON "seasons"("invite");

-- CreateIndex
CREATE UNIQUE INDEX "seasons_leagueId_name_key" ON "seasons"("leagueId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "point_revisions_pointId_version_key" ON "point_revisions"("pointId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "users_rosterId_key" ON "users"("rosterId");

-- CreateIndex
CREATE INDEX "teams_seasonId_idx" ON "teams"("seasonId");

-- CreateIndex
CREATE INDEX "film_sessions_seasonId_idx" ON "film_sessions"("seasonId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_rosterId_fkey" FOREIGN KEY ("rosterId") REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_leagueId_fkey" FOREIGN KEY ("leagueId") REFERENCES "leagues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "seasons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "film_sessions" ADD CONSTRAINT "film_sessions_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "seasons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point_revisions" ADD CONSTRAINT "point_revisions_pointId_fkey" FOREIGN KEY ("pointId") REFERENCES "points"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point_revisions" ADD CONSTRAINT "point_revisions_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
