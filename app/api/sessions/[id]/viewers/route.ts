import { NextResponse } from 'next/server';
import { gameAccess } from '@/lib/history';
import { prisma } from '@/lib/prisma';
import { getSocketInstance } from '@/lib/socket';
import { isTracking } from '@/lib/points';

type Context = { params: Promise<{ id: string }> };
const denied = () => NextResponse.json({ error: 'Access denied' }, { status: 403 });

export async function GET(_: Request, { params }: Context) {
  const { id } = await params;
  if (!await gameAccess(id)) return denied();
  const viewers = await prisma.activeViewer.findMany({
    where: { sessionId: id, lastActive: { gt: new Date(Date.now() - 60000) } },
    include: { user: { select: { username: true } } },
    orderBy: { joinedAt: 'asc' },
  });
  const sockets = getSocketInstance()?.sockets.sockets;
  return NextResponse.json(viewers.filter(v => v.socketId && (!sockets || sockets.has(v.socketId)))
    .map(v => ({ userId: v.userId, name: v.user.username, tracking: isTracking(v.lastScoredAt) })));
}

export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  const access = await gameAccess(id);
  if (!access) return denied();
  const { socketId } = await request.json();
  if (typeof socketId !== 'string' || !socketId || socketId.length > 100) return denied();
  const key = { sessionId: id, userId: access.userId };
  await prisma.activeViewer.upsert({
    where: { sessionId_userId: key },
    update: { socketId, lastActive: new Date() },
    create: { ...key, socketId },
  });
  return new NextResponse(null, { status: 204 });
}

export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  const access = await gameAccess(id);
  if (!access) return denied();
  const socketId = new URL(request.url).searchParams.get('socketId');
  if (socketId) await prisma.activeViewer.deleteMany({ where: { sessionId: id, userId: access.userId, socketId } });
  return new NextResponse(null, { status: 204 });
}
