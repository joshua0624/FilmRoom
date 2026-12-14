import { roomTicket } from '@/lib/room';
import { attendanceFor } from '@/lib/attendance';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { isLeagueMember, isLeagueAdmin } from '@/lib/leagueHelpers';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getSession();

    if (!session?.user.id || session.user.isGuest)
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    const userId = session.user.id;
    const filmSession = await prisma.filmSession.findUnique({
      where: { id },
      include: {
        teamA: {
          select: {
            id: true,
            name: true,
            color: true,
            players: {
              select: {
                id: true,
                name: true, athleteId: true,
              },
            },
          },
        },
        teamB: {
          select: {
            id: true,
            name: true,
            color: true,
            players: {
              select: {
                id: true,
                name: true, athleteId: true,
              },
            },
          },
        },
        creator: {
          select: {
            id: true,
            username: true,
          },
        },
        attendance: { select: { athleteId: true } },
        points: {
          where: { deletedAt: null },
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
        },
        notes: {
          where: { OR: [
            { visibility: 'PUBLIC' }, { createdByUserId: userId },
            { createdBy: { teamMemberships: { some: { team: { members: { some: { userId } } } } } } },
          ] },
          include: {
            createdBy: {
              select: {
                id: true,
                username: true,
              },
            },
          },
          orderBy: {
            timestamp: 'asc',
          },
        },
      },
    });

    if (!filmSession) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    if (!await isLeagueMember(userId, filmSession.leagueId)) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    return NextResponse.json({ ...filmSession, ticket: roomTicket(filmSession.id, true) });
  } catch (error) {
    console.error('Error fetching session:', error);
    return NextResponse.json(
      { error: 'Failed to fetch session' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getSession();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const filmSession = await prisma.filmSession.findUnique({
      where: { id },
    });

    if (!filmSession) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    if (session.user.isRoster || !await isLeagueAdmin(session.user.id, filmSession.leagueId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await prisma.filmSession.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting session:', error);
    return NextResponse.json(
      { error: 'Failed to delete session' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getSession();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const filmSession = await prisma.filmSession.findUnique({
      where: { id },
    });

    if (!filmSession) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    // Only creator or league admin can edit session
    const isCreator = filmSession.creatorId === session.user.id;
    const isAdmin = await isLeagueAdmin(session.user.id, filmSession.leagueId);
    if ((!isCreator || !await isLeagueMember(session.user.id, filmSession.leagueId)) && !isAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const { week, countTowardsStats } = body;

    const data: Record<string, any> = {};

    // Validate and set week if provided
    if (week !== undefined) {
      let validatedWeek: number | null = null;
      if (week !== null && week !== '') {
        const weekNum = parseInt(week);
        if (isNaN(weekNum) || weekNum < 1 || weekNum > 52) {
          return NextResponse.json(
            { error: 'Week must be a number between 1 and 52' },
            { status: 400 }
          );
        }
        validatedWeek = weekNum;
      }
      data.week = validatedWeek;
    }

    // Set countTowardsStats if provided
    if (typeof countTowardsStats === 'boolean') {
      data.countTowardsStats = countTowardsStats;
    }

    if (body.absentPlayerIds !== undefined) {
      const { teamAId, teamBId } = filmSession;
      const present = await attendanceFor(teamAId, teamBId, body.absentPlayerIds);
      if (!present) return NextResponse.json({ error: 'Check attendance' }, { status: 400 });
      // Do not erase past appearances for people no longer on the roster.
      const roster = await prisma.player.findMany({
        where: { teamId: { in: [teamAId, teamBId].filter((id): id is string => !!id) } },
        select: { athleteId: true },
      });
      data.attendance = {
        deleteMany: { athleteId: { in: roster.map(p => p.athleteId) } },
        create: present,
      };
      data.attendanceRecorded = true;
    }

    // Update session
    const updatedSession = await prisma.filmSession.update({
      where: { id },
      data,
      include: {
        teamA: {
          select: {
            id: true,
            name: true,
            color: true,
          },
        },
        teamB: {
          select: {
            id: true,
            name: true,
            color: true,
          },
        },
        creator: {
          select: {
            id: true,
            username: true,
          },
        },
        _count: {
          select: {
            points: { where: { deletedAt: null } },
            notes: true,
          },
        },
      },
    });

    return NextResponse.json(updatedSession);
  } catch (error) {
    console.error('Error updating session:', error);
    return NextResponse.json(
      { error: 'Failed to update session' },
      { status: 500 }
    );
  }
}





