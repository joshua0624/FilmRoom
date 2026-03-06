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
      return NextResponse.json(
        { error: 'leagueId parameter is required' },
        { status: 400 }
      );
    }

    const isGuest = (session.user as any)?.isGuest || false;

    // For guest users, check if the league is public
    if (isGuest) {
      const league = await prisma.league.findUnique({
        where: { id: leagueId },
        select: { isPublic: true },
      });

      if (!league || !league.isPublic) {
        return NextResponse.json(
          { error: 'Guests can only access public leagues' },
          { status: 403 }
        );
      }
    } else {
      // For regular users, validate they are a member of the league
      const hasLeagueAccess = await isLeagueMember(session.user.id, leagueId);
      if (!hasLeagueAccess) {
        return NextResponse.json(
          { error: 'You do not have access to this league' },
          { status: 403 }
        );
      }
    }

    // Build week filter
    let weekFilter: any = undefined;
    if (weeksParam && weeksParam.trim() !== '') {
      const weeks = weeksParam.split(',')
        .map(w => parseInt(w.trim()))
        .filter(w => !isNaN(w) && w >= 1 && w <= 52);

      if (weeks.length > 0) {
        weekFilter = { in: weeks };
      }
    }

    // Build session filter - include sessions with at least one preset roster
    // This ensures we're only counting stats from sessions with actual team rosters
    // Also filter by league
    const baseFilter: any = {
      leagueId,
      OR: [
        { teamAId: { not: null } },
        { teamBId: { not: null } },
      ],
      ...(includeHidden ? {} : { countTowardsStats: true }),
    };

    // Build AND conditions array
    const andConditions: any[] = [baseFilter];

    // Add week filter if provided
    if (weekFilter) {
      andConditions.push({ week: weekFilter });
    }

    // If opponent filter is specified, add it to the filter
    if (opponentTeamId && opponentTeamId.trim() !== '') {
      andConditions.push({
        OR: [
          { teamAId: opponentTeamId },
          { teamBId: opponentTeamId },
        ],
      });
    }

    const sessionFilter: any =
      andConditions.length === 1 ? baseFilter : { AND: andConditions };

    // Get all sessions matching the filter
    const sessions = await prisma.filmSession.findMany({
      where: sessionFilter,
      select: {
        id: true,
        teamAId: true,
        teamBId: true,
        week: true,
        teamA: {
          select: {
            id: true,
            name: true,
          },
        },
        teamB: {
          select: {
            id: true,
            name: true,
          },
        },
        teamACustomName: true,
        teamBCustomName: true,
      },
    });

    const sessionIds = sessions.map((s) => s.id);

    if (sessionIds.length === 0) {
      return NextResponse.json([]);
    }

    // Get all points from these sessions with their teamId
    const points = await prisma.point.findMany({
      where: {
        sessionId: { in: sessionIds },
        OR: [
          { scorerName: { not: null } },
          { assisterName: { not: null } },
        ],
      },
      select: {
        scorerName: true,
        assisterName: true,
        sessionId: true,
        teamId: true,
      },
    });

    console.log(`[Stats API] Found ${points.length} points from ${sessionIds.length} sessions`);
    console.log(`[Stats API] Sample points:`, points.slice(0, 5));

    // Get all players from the league (optionally filtered by team)
    const allPlayers = await prisma.player.findMany({
      where: {
        team: {
          leagueId,
          ...(teamId ? { id: teamId } : {}),
        },
      },
      select: {
        id: true,
        teamId: true,
        name: true,
      },
    });

    console.log(`[Stats API] Found ${allPlayers.length} total players`);
    console.log(`[Stats API] Sample players:`, allPlayers.slice(0, 5));

    // Create a case-insensitive map of all player names (normalized to lowercase)
    // This allows us to match points regardless of case differences
    const normalizedPlayerNames = new Set<string>();
    const nameToOriginalName = new Map<string, string>(); // lowercase -> original case
    
    allPlayers.forEach((player) => {
      const normalizedName = player.name.trim().toLowerCase();
      normalizedPlayerNames.add(normalizedName);
      // Store the original name for the first occurrence (or we could use the most common one)
      if (!nameToOriginalName.has(normalizedName)) {
        nameToOriginalName.set(normalizedName, player.name.trim());
      }
    });

    console.log(`[Stats API] Normalized player names count: ${normalizedPlayerNames.size}`);
    console.log(`[Stats API] Sample normalized names:`, Array.from(normalizedPlayerNames).slice(0, 10));

    // Helper function to normalize and check if a name matches a player
    const normalizeName = (name: string | null): string | null => {
      if (!name) return null;
      return name.trim().toLowerCase();
    };

    const getOriginalName = (normalizedName: string): string => {
      return nameToOriginalName.get(normalizedName) || normalizedName;
    };

    // Aggregate stats
    const statsMap = new Map<
      string,
      { goals: number; assists: number; gamesPlayed: Set<string> }
    >();

    let unmatchedScorers: string[] = [];
    let matchedScorers: string[] = [];

    // Count goals
    points.forEach((point) => {
      if (!point.scorerName) return;

      const normalizedScorerName = normalizeName(point.scorerName);
      if (!normalizedScorerName) return;

      // Check if player name exists in ANY team's roster (case-insensitive)
      // The requirement is to count ALL players who have points in sessions with preset rosters
      const isValidPlayer = normalizedPlayerNames.has(normalizedScorerName);

      if (isValidPlayer) {
        // Use the original name from the database for consistency
        const originalName = getOriginalName(normalizedScorerName);
        
        if (!statsMap.has(originalName)) {
          statsMap.set(originalName, {
            goals: 0,
            assists: 0,
            gamesPlayed: new Set(),
          });
        }
        const stats = statsMap.get(originalName)!;
        stats.goals += 1;
        stats.gamesPlayed.add(point.sessionId);
        matchedScorers.push(point.scorerName);
      } else {
        unmatchedScorers.push(point.scorerName);
      }
    });

    console.log(`[Stats API] Matched ${matchedScorers.length} scorer names`);
    console.log(`[Stats API] Unmatched scorer names:`, [...new Set(unmatchedScorers)].slice(0, 10));

    let unmatchedAssisters: string[] = [];
    let matchedAssisters: string[] = [];

    // Count assists (excluding "Unassisted")
    points.forEach((point) => {
      if (
        !point.assisterName ||
        point.assisterName === 'Unassisted'
      ) {
        return;
      }

      const normalizedAssisterName = normalizeName(point.assisterName);
      if (!normalizedAssisterName) return;

      // Check if player name exists in ANY team's roster (case-insensitive)
      const isValidPlayer = normalizedPlayerNames.has(normalizedAssisterName);

      if (isValidPlayer) {
        // Use the original name from the database for consistency
        const originalName = getOriginalName(normalizedAssisterName);
        
        if (!statsMap.has(originalName)) {
          statsMap.set(originalName, {
            goals: 0,
            assists: 0,
            gamesPlayed: new Set(),
          });
        }
        const stats = statsMap.get(originalName)!;
        stats.assists += 1;
        stats.gamesPlayed.add(point.sessionId);
        matchedAssisters.push(point.assisterName);
      } else {
        unmatchedAssisters.push(point.assisterName);
      }
    });

    console.log(`[Stats API] Matched ${matchedAssisters.length} assister names`);
    console.log(`[Stats API] Unmatched assister names:`, [...new Set(unmatchedAssisters)].slice(0, 10));
    console.log(`[Stats API] Total unique players in stats: ${statsMap.size}`);

    // Handle single game leaders mode
    if (viewMode === 'singleGame') {
      // Create a map to track per-session stats for each player
      const singleGameStatsMap = new Map<
        string,
        Map<string, { goals: number; assists: number }>
      >(); // playerName -> sessionId -> stats

      // Process points to get per-session stats
      points.forEach((point) => {
        // Process scorer
        if (point.scorerName) {
          const normalizedScorerName = normalizeName(point.scorerName);
          if (normalizedScorerName && normalizedPlayerNames.has(normalizedScorerName)) {
            const originalName = getOriginalName(normalizedScorerName);
            if (!singleGameStatsMap.has(originalName)) {
              singleGameStatsMap.set(originalName, new Map());
            }
            const playerSessions = singleGameStatsMap.get(originalName)!;
            if (!playerSessions.has(point.sessionId)) {
              playerSessions.set(point.sessionId, { goals: 0, assists: 0 });
            }
            playerSessions.get(point.sessionId)!.goals += 1;
          }
        }

        // Process assister
        if (point.assisterName && point.assisterName !== 'Unassisted') {
          const normalizedAssisterName = normalizeName(point.assisterName);
          if (normalizedAssisterName && normalizedPlayerNames.has(normalizedAssisterName)) {
            const originalName = getOriginalName(normalizedAssisterName);
            if (!singleGameStatsMap.has(originalName)) {
              singleGameStatsMap.set(originalName, new Map());
            }
            const playerSessions = singleGameStatsMap.get(originalName)!;
            if (!playerSessions.has(point.sessionId)) {
              playerSessions.set(point.sessionId, { goals: 0, assists: 0 });
            }
            playerSessions.get(point.sessionId)!.assists += 1;
          }
        }
      });

      // Build array of ALL games (not just best per player)
      const singleGameLeaders: Array<{
        playerName: string;
        singleGameValue: number;
        goals: number;
        assists: number;
        sessionId: string;
        week: number | null;
        opponent: string | null;
      }> = [];

      // Create a map of session details for quick lookup
      const sessionDetailsMap = new Map(
        sessions.map((s) => [
          s.id,
          {
            week: s.week,
            teamAId: s.teamAId,
            teamBId: s.teamBId,
            teamAName: s.teamA?.name || s.teamACustomName,
            teamBName: s.teamB?.name || s.teamBCustomName,
          },
        ])
      );

      singleGameStatsMap.forEach((playerSessions, playerName) => {
        playerSessions.forEach((stats, sessionId) => {
          let value = 0;
          if (singleGameCategory === 'points') {
            value = stats.goals;
          } else if (singleGameCategory === 'assists') {
            value = stats.assists;
          } else if (singleGameCategory === 'combined') {
            value = stats.goals + stats.assists;
          }

          if (value > 0) {
            const sessionDetails = sessionDetailsMap.get(sessionId);

            // Determine opponent based on player's team
            // For now, we'll show "vs Team A/Team B" format
            // If we need to determine which team the player is on, we'd need additional logic
            let opponent = null;
            if (sessionDetails) {
              const teamAName = sessionDetails.teamAName || 'Team A';
              const teamBName = sessionDetails.teamBName || 'Team B';
              opponent = `${teamAName} vs ${teamBName}`;
            }

            singleGameLeaders.push({
              playerName,
              singleGameValue: value,
              goals: stats.goals,
              assists: stats.assists,
              sessionId,
              week: sessionDetails?.week || null,
              opponent,
            });
          }
        });
      });

      // Sort by single game value (descending)
      singleGameLeaders.sort((a, b) => b.singleGameValue - a.singleGameValue);

      console.log(`[Stats API] Returning ${singleGameLeaders.length} single game performances`);
      return NextResponse.json(singleGameLeaders);
    }

    // Convert to array and format (cumulative mode)
    let stats = Array.from(statsMap.entries())
      .map(([playerName, data]) => {
        const gamesPlayed = data.gamesPlayed.size;
        const pointsPerGame = gamesPlayed > 0 ? data.goals / gamesPlayed : 0;
        const assistsPerGame = gamesPlayed > 0 ? data.assists / gamesPlayed : 0;
        return {
          playerName,
          goals: data.goals,
          assists: data.assists,
          gamesPlayed,
          pointsPerGame,
          assistsPerGame,
        };
      });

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

    console.log(`[Stats API] Returning ${stats.length} player stats`);
    console.log(`[Stats API] Top 5 stats:`, stats.slice(0, 5));

    return NextResponse.json(stats);
  } catch (error) {
    console.error('Error fetching stats:', error);
    return NextResponse.json(
      { error: 'Failed to fetch stats' },
      { status: 500 }
    );
  }
}

