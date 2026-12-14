import { recordChange } from '@/lib/history';
import { pointInput, pointCredits } from '@/lib/pointInput';
import { DUPLICATE_WINDOW } from '@/lib/points';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { emitToSession } from '@/lib/socket';
import { isLeagueMember } from '@/lib/leagueHelpers';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getSession();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check if user has access to the session
    const filmSession = await prisma.filmSession.findUnique({
      where: { id },
      select: {
        id: true,
        creatorId: true,
        leagueId: true,
      },
    });

    if (!filmSession) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    const hasAccess = await isLeagueMember(session.user.id, filmSession.leagueId);

    if (!hasAccess) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const points = await prisma.point.findMany({
      where: { sessionId: id, deletedAt: null },
      include: {
        markedBy: {
          select: {
            id: true,
            username: true,
          },
        },
      },
      orderBy: {
        timestamp: 'asc',
      },
    });

    return NextResponse.json(points);
  } catch (error) {
    console.error('Error fetching points:', error);
    return NextResponse.json(
      { error: 'Failed to fetch points' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getSession();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsed = pointInput.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Invalid point details' }, { status: 400 });
    const { timestamp, teamIdentifier, notes, confirmDuplicateId } = parsed.data;

    // Check if user has access to the session
    const filmSession = await prisma.filmSession.findUnique({
      where: { id },
      select: {
        id: true,
        creatorId: true,
        leagueId: true, teamAId: true, teamBId: true,
      },
    });

    if (!filmSession) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    const hasAccess = await isLeagueMember(session.user.id, filmSession.leagueId);

    if (!hasAccess) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const teamId = teamIdentifier === 'A' ? filmSession.teamAId : filmSession.teamBId;
    const players = teamId ? await prisma.player.findMany({ where: { teamId } }) : [];
    const credits = pointCredits(parsed.data, teamId ? { id: teamId, players } : null);
    if (!credits) return NextResponse.json({ error: 'Select players from the scoring team' }, { status: 400 });

    // Serialize submissions to the same game, including simultaneous saves from different devices.
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM film_sessions WHERE id = ${id} FOR UPDATE`;
      const duplicate = await tx.point.findFirst({
        where: {
          sessionId: id, teamIdentifier, deletedAt: null,
          timestamp: { gte: timestamp - DUPLICATE_WINDOW, lte: timestamp + DUPLICATE_WINDOW },
        },
        select: { id: true, timestamp: true, markedBy: { select: { username: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      });
      if (duplicate && duplicate.id !== confirmDuplicateId) return { duplicate };
      const point = await tx.point.create({
        data: { sessionId: id, timestamp, teamIdentifier, ...credits, notes: notes || null, markedByUserId: session.user.id },
        include: { markedBy: { select: { id: true, username: true } } },
      });
      await recordChange(tx, point, session.user.id, 'create');
      return { point };
    });
    if (!result.point) return NextResponse.json(result, { status: 409 });
    const point = result.point;
    // Emit socket event for real-time sync
    emitToSession(id, 'point-created', point);

    return NextResponse.json(point, { status: 201 });
  } catch (error) {
    console.error('Error creating point:', error);
    return NextResponse.json(
      { error: 'Failed to create point' },
      { status: 500 }
    );
  }
}

