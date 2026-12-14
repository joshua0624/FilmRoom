import { prisma } from '@/lib/prisma';
import { currentSeason, newestFirst } from '@/lib/seasons';
import { defaultLeagueId } from '@/lib/defaultLeague';

// Public entry is limited to the current season of one designated public league.
export async function entrySeason(invite: string) {
  if (!invite) {
    return prisma.season.findFirst({
      where: { leagueId: defaultLeagueId, league: { isPublic: true } },
      orderBy: [...newestFirst], select: { id: true },
    });
  }
  const season = await prisma.season.findUnique({ where: { invite }, select: { leagueId: true, id: true } });
  if (!season || (await currentSeason(season.leagueId)).id !== season.id) return null;
  return season;
}

// Never reuse a password account or take an account ID from the browser.
export async function rosterLogin(invite: string, playerId: string) {
  if (!playerId) return null;
  const season = await entrySeason(invite);
  if (!season) return null;
  const player = await prisma.player.findFirst({
    where: { id: playerId, team: { seasonId: season.id } },
    include: { team: { include: { season: true } } },
  });
  if (!player) return null;
  const label = `${player.name} · ${player.team.name} · ${player.team.season.name}`;
  const collision = await prisma.user.findUnique({ where: { username: label }, select: { id: true } });
  const user = await prisma.user.upsert({
    where: { rosterId: player.id },
    update: {},
    create: { rosterId: player.id, username: collision ? label + ' · ' + player.id.slice(-6) : label, passwordHash: '' },
  });
  await prisma.teamMember.upsert({
    where: { teamId_userId: { teamId: player.teamId, userId: user.id } },
    create: { teamId: player.teamId, userId: user.id },
    update: { isAdmin: false },
  });
  return { id: user.id, name: player.name, email: null, isRoster: true };
}
