import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { currentSeason } from '@/lib/seasons';

export async function POST(request: Request) {
  const { invite } = await request.json();
  const missing = () => NextResponse.json({ error: 'Ask your organizer for the current player link.' }, { status: 404 });
  if (typeof invite !== 'string' || !invite) return missing();
  const season = await prisma.season.findUnique({
    where: { invite },
    select: { id: true, name: true, leagueId: true, league: { select: { name: true } },
      teams: { orderBy: { name: 'asc' }, select: { id: true, name: true, color: true,
        players: { orderBy: { name: 'asc' }, select: { id: true, name: true } } } } },
  });
  if (!season || (await currentSeason(season.leagueId)).id !== season.id) return missing();
  return NextResponse.json(season, { headers: { 'Cache-Control': 'no-store' } });
}
