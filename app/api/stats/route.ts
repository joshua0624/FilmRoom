import { seasonFilter } from '@/lib/seasons';
import { summarizeGames } from '@/lib/stats';
import type { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { isLeagueMember } from '@/lib/leagueHelpers';

export async function GET(request: NextRequest) {
  try {
    const session = await getSession();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const leagueId = searchParams.get('leagueId');
    const teamId = searchParams.get('teamId');
    const weeksParam = searchParams.get('weeks');
    const opponentTeamId = searchParams.get('opponentTeamId');
    const sortBy = searchParams.get('sortBy') || 'goals'; // 'goals', 'assists', or 'combined'
    const minGoalsPerGame = searchParams.get('minGoalsPerGame');
    const maxGoalsPerGame = searchParams.get('maxGoalsPerGame');
    const minAssistsPerGame = searchParams.get('minAssistsPerGame');
    const maxAssistsPerGame = searchParams.get('maxAssistsPerGame');
    const viewMode = searchParams.get('viewMode') || 'cumulative';
    const singleGameCategory = searchParams.get('singleGameCategory') || 'points';
    const includeHidden = searchParams.get('includeHidden') === 'true';

    // Validate required leagueId parameter
    if (!leagueId) {
      return NextResponse.json({ error: 'leagueId parameter is required' }, { status: 400 });
    }

    const isGuest = (session.user as any)?.isGuest || false;

    // For guest users, check if the league is public
    if (isGuest) {
      const league = await prisma.league.findUnique({
        where: { id: leagueId },
        select: { isPublic: true },
      });

      if (!league || !league.isPublic) {
        return NextResponse.json({ error: 'Guests can only access public leagues' }, { status: 403 });
      }
    } else {
      // For regular users, validate they are a member of the league
      const hasLeagueAccess = await isLeagueMember(session.user.id, leagueId);
      if (!hasLeagueAccess) {
        return NextResponse.json({ error: 'You do not have access to this league' }, { status: 403 });
      }
    }

    const weeks = weeksParam
      ?.split(',')
      .map(Number)
      .filter((w) => Number.isInteger(w) && w >= 1 && w <= 52);
    const where: Prisma.FilmSessionWhereInput = {
      leagueId,
      ...(await seasonFilter(leagueId, searchParams.get('season'))),
      OR: [{ teamAId: { not: null } }, { teamBId: { not: null } }],
      ...(includeHidden ? {} : { countTowardsStats: true }),
      ...(weeks?.length ? { week: { in: weeks } } : {}),
    };
    // Share the same attendance and credit calculation with the interactive table.
    // Never send account data, notes or invitations with the public stats projection.
    if (viewMode === 'board') {
      const games = await prisma.filmSession.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          week: true,
          teamAId: true,
          teamBId: true,
          createdAt: true,
          teamACustomName: true,
          teamBCustomName: true,
          teamAColor: true,
          teamBColor: true,
          youtubeUrl: true,
          shareToken: isGuest,
          countTowardsStats: true,
          season: { select: { name: true } },
          teamA: { select: { name: true } },
          teamB: { select: { name: true } },
          attendanceRecorded: true,
          attendance: { select: { athlete: { select: { id: true, name: true } }, teamId: true } },
          points: {
            where: { deletedAt: null },
            orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
            select: {
              id: true,
              timestamp: true,
              teamIdentifier: true,
              teamId: true,
              scorer: { select: { id: true, name: true } },
              assister: { select: { id: true, name: true } },
              scorerName: true,
              assisterName: true,
            },
          },
        },
      });
      return NextResponse.json(games);
    }
    const sessions = await prisma.filmSession.findMany({
      where,
      select: {
        id: true,
        week: true,
        teamAId: true,
        teamBId: true,
        teamACustomName: true,
        teamBCustomName: true,
        teamA: { select: { name: true } },
        teamB: { select: { name: true } },
        attendanceRecorded: true,
        attendance: { select: { athlete: true, teamId: true } },
        points: {
          where: { deletedAt: null },
          select: {
            teamIdentifier: true,
            teamId: true,
            scorer: true,
            assister: true,
            scorerName: true,
            assisterName: true,
          },
        },
      },
    });
    const summary = summarizeGames(sessions, teamId, opponentTeamId, singleGameCategory);
    const headers = {
      'X-Unresolved-Credits': String(summary.unresolved),
      'X-Incomplete-Attendance': String(summary.incomplete || summary.stats.some((s) => s.estimated)),
    };
    if (viewMode === 'singleGame') return NextResponse.json(summary.performances, { headers });
    let stats = summary.stats;

    // Filter by per-game averages
    if (minGoalsPerGame) {
      const min = parseFloat(minGoalsPerGame);
      if (!isNaN(min)) {
        stats = stats.filter((s) => s.pointsPerGame >= min);
      }
    }
    if (maxGoalsPerGame) {
      const max = parseFloat(maxGoalsPerGame);
      if (!isNaN(max)) {
        stats = stats.filter((s) => s.pointsPerGame <= max);
      }
    }
    if (minAssistsPerGame) {
      const min = parseFloat(minAssistsPerGame);
      if (!isNaN(min)) {
        stats = stats.filter((s) => s.assistsPerGame >= min);
      }
    }
    if (maxAssistsPerGame) {
      const max = parseFloat(maxAssistsPerGame);
      if (!isNaN(max)) {
        stats = stats.filter((s) => s.assistsPerGame <= max);
      }
    }

    // Sort
    stats.sort((a, b) => {
      if (sortBy === 'assists') {
        return b.assists - a.assists || b.goals - a.goals;
      } else if (sortBy === 'combined') {
        const aCombined = a.goals + a.assists;
        const bCombined = b.goals + b.assists;
        return bCombined - aCombined;
      } else if (sortBy === 'goalsPerGame') {
        return b.pointsPerGame - a.pointsPerGame || b.assistsPerGame - a.assistsPerGame;
      } else if (sortBy === 'assistsPerGame') {
        return b.assistsPerGame - a.assistsPerGame || b.pointsPerGame - a.pointsPerGame;
      } else if (sortBy === 'combinedPerGame') {
        const aCombinedPerGame = a.pointsPerGame + a.assistsPerGame;
        const bCombinedPerGame = b.pointsPerGame + b.assistsPerGame;
        return bCombinedPerGame - aCombinedPerGame;
      }
      return b.goals - a.goals || b.assists - a.assists;
    });

    return NextResponse.json(stats, { headers });
  } catch (error) {
    console.error('Error fetching stats:', error);
    return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
  }
}
