import { prisma } from '@/lib/prisma';
import { currentSeason } from '@/lib/seasons';

// Never reuse a password account or take an account ID from the browser.
export async function rosterLogin(invite: string, playerId: string) {
  if (!invite || !playerId) return null;
  const player = await prisma.player.findFirst({
    where: { id: playerId, team: { season: { invite } } },
    include: { team: { include: { season: true } } },
  });
  if (!player || (await currentSeason(player.team.leagueId)).id !== player.team.seasonId) return null;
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
