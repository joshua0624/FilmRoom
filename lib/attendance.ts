import { prisma } from '@/lib/prisma';

export async function attendanceFor(teamAId: string | null, teamBId: string | null, absent: unknown) {
  if (!Array.isArray(absent) || absent.some(id => typeof id !== 'string')) return null;
  const ids = [teamAId, teamBId].filter((id): id is string => Boolean(id));
  if (teamAId && teamAId === teamBId) return null;
  const roster = await prisma.player.findMany({
    where: { teamId: { in: ids } }, select: { id: true, teamId: true, athleteId: true },
  });
  if (absent.some(id => !roster.some(p => p.id === id))) return null;
  const present = roster.filter(p => !absent.includes(p.id))
    .map(({ athleteId, teamId }) => ({ athleteId, teamId }));
  if (new Set(present.map(p => p.athleteId)).size !== present.length) return null;
  return present;
}
