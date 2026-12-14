import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { isLeagueAdmin, isLeagueMember } from '@/lib/leagueHelpers';
import { prisma } from '@/lib/prisma';
import { newestFirst } from '@/lib/seasons';

type Context = { params: Promise<{ id: string }> };
const forbidden = () => NextResponse.json({ error: 'Access denied' }, { status: 403 });
export async function GET(_: Request, { params }: Context) {
  const { id } = await params;
  const user = (await getSession())?.user;
  if (!user) return forbidden();
  const allowed = user.isGuest
    ? await prisma.league.findFirst({ where: { id, isPublic: true }, select: { id: true } })
    : await isLeagueMember(user.id, id);
  if (!allowed) return forbidden();
  const admin = !user.isRoster && !user.isGuest && await isLeagueAdmin(user.id, id);
  const seasons = await prisma.season.findMany({
    where: { leagueId: id }, orderBy: [...newestFirst],
    select: { id: true, name: true, invite: admin },
  });
  return NextResponse.json({ seasons, admin });
}

export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  const user = (await getSession())?.user;
  if (!user || user.isRoster || user.isGuest || !await isLeagueAdmin(user.id, id)) return forbidden();
  const { name } = await request.json();
  if (typeof name !== 'string' || !name.trim() || name.length > 60)
    return NextResponse.json({ error: 'Enter a season name' }, { status: 400 });
  const existing = await prisma.season.findFirst({ where: { leagueId: id, name: name.trim() } });
  if (existing) return NextResponse.json({ error: 'Season already exists' }, { status: 409 });
  return NextResponse.json(await prisma.season.create({ data: { leagueId: id, name: name.trim() } }), { status: 201 });
}
