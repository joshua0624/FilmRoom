import { NextResponse } from 'next/server';
import { pointInput, pointCredits } from '@/lib/pointInput';
import { changePoint, conflict, gameAccess } from '@/lib/history';
import { prisma } from '@/lib/prisma';

type Context = { params: Promise<{ id: string; pointId: string }> };

async function mutate(request: Request, { params }: Context, remove: boolean) {
  const { id, pointId } = await params;
  const access = await gameAccess(id);
  if (!access) return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  const point = await prisma.point.findFirst({ where: { id: pointId, sessionId: id, deletedAt: null } });
  if (!point) return NextResponse.json({ error: 'Point unavailable' }, { status: 404 });
  const version = request.headers.get('If-Match');
  if (version !== null && version !== String(point.version)) return conflict();
  if (remove) return changePoint(point, access.userId, 'remove', { deletedAt: new Date() });

  const parsed = pointInput.partial().safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid point details' }, { status: 400 });
  const { timestamp, teamIdentifier, notes } = parsed.data;
  const teamId = (teamIdentifier ?? point.teamIdentifier) === 'A' ? access.game.teamAId : access.game.teamBId;
  const players = teamId ? await prisma.player.findMany({ where: { teamId } }) : [];
  const credits = pointCredits(parsed.data, teamId ? { id: teamId, players } : null, point);
  if (!credits) return NextResponse.json({ error: 'Select players from the scoring team' }, { status: 400 });
  return changePoint(point, access.userId, 'edit', { timestamp, teamIdentifier, notes, ...credits });
}

export const PATCH = (request: Request, context: Context) => mutate(request, context, false);
export const DELETE = (request: Request, context: Context) => mutate(request, context, true);
