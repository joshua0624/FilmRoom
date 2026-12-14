import { prisma } from '@/lib/prisma';

export const newestFirst = [{ createdAt: 'desc' }, { id: 'desc' }] as const;

export function currentSeason(leagueId: string) {
  return prisma.season.findFirstOrThrow({
    where: { leagueId }, orderBy: [...newestFirst], select: { id: true },
  });
}

export async function seasonFilter(leagueId: string, selection: string | null) {
  if (selection === 'all') return {};
  return { seasonId: selection || (await currentSeason(leagueId)).id };
}
