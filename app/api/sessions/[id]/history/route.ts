import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { changePoint, conflict, gameAccess, snapshot } from '@/lib/history';

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  const { id } = await params;
  if (!await gameAccess(id)) return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  return NextResponse.json(await prisma.pointRevision.findMany({
    where: { point: { sessionId: id } },
    include: { actor: { select: { username: true } }, point: { select: { version: true } } },
    orderBy: [{ createdAt: 'desc' }, { version: 'desc' }],
  }));
}

export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  const access = await gameAccess(id);
  if (!access) return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  const { revisionId, version } = await request.json();
  if (typeof revisionId !== 'string') return NextResponse.json({ error: 'Choose a revision' }, { status: 400 });
  const revision = await prisma.pointRevision.findFirst({
    where: { id: revisionId, point: { sessionId: id } }, include: { point: true },
  });
  if (!revision) return NextResponse.json({ error: 'Revision unavailable' }, { status: 404 });
  if (revision.point.version !== version) return conflict();
  // Restore the selected state. For a removal, bring back the last visible state.
  const state = (revision.after ?? revision.before) as ReturnType<typeof snapshot> | null;
  if (!state) return conflict();
  return changePoint(revision.point, access.userId, 'restore', { ...state, deletedAt: null });
}
