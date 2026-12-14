import { NextResponse } from 'next/server';
import type { Point, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { emitToSession } from '@/lib/socket';
import { isLeagueMember } from '@/lib/leagueHelpers';
import { getSession } from '@/lib/session';

export const recorder = { markedBy: { select: { id: true, username: true } } } as const;

export function snapshot(p: Point) {
  const { teamIdentifier, teamId, scorerId, scorerName, assisterId, assisterName, notes } = p;
  return { teamIdentifier, teamId, scorerId, scorerName, assisterId, assisterName, notes, timestamp: Number(p.timestamp) };
}

export async function gameAccess(id: string) {
  const session = await getSession();
  if (!session?.user.id || session.user.isGuest) return null;
  const game = await prisma.filmSession.findUnique({ where: { id } });
  if (!game || !(await isLeagueMember(session.user.id, game.leagueId))) return null;
  return { game, userId: session.user.id };
}

export async function recordChange(tx: Prisma.TransactionClient, point: Point, actorId: string,
  action: 'create' | 'edit' | 'remove' | 'restore', previous?: Point) {
  await tx.pointRevision.create({ data: {
    pointId: point.id, actorId, action, version: point.version,
    before: previous && !previous.deletedAt ? snapshot(previous) : undefined,
    after: point.deletedAt ? undefined : snapshot(point),
  } });
  const now = new Date();
  await tx.activeViewer.upsert({
    where: { sessionId_userId: { sessionId: point.sessionId, userId: actorId } },
    create: { sessionId: point.sessionId, userId: actorId, lastScoredAt: now },
    update: { lastActive: now, lastScoredAt: now },
  });
}

export async function changePoint(previous: Point, actorId: string, action: 'edit' | 'remove' | 'restore',
  data: Prisma.PointUncheckedUpdateInput) {
  const result = await prisma.$transaction(async tx => {
    const saved = await tx.point.updateMany({
      where: { id: previous.id, version: previous.version },
      data: { ...data, version: { increment: 1 } },
    });
    if (!saved.count) return null;
    const point = await tx.point.findUniqueOrThrow({ where: { id: previous.id }, include: recorder });
    await recordChange(tx, point, actorId, action, previous);
    return point;
  });
  if (!result) return conflict();
  emitToSession(result.sessionId, result.deletedAt ? 'point-deleted' : 'point-updated', result.deletedAt ? result.id : result);
  return NextResponse.json(result);
}

export function conflict() {
  return NextResponse.json({ error: 'This point changed. Refresh before making another correction.' }, { status: 409 });
}
