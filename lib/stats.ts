type Athlete = { id: string; name: string };
type Game = {
  id: string;
  week: number | null;
  teamAId: string | null;
  teamBId: string | null;
  teamA: { name: string } | null;
  teamB: { name: string } | null;
  teamACustomName: string | null;
  teamBCustomName: string | null;
  attendanceRecorded: boolean;
  attendance: { teamId: string; athlete: Athlete }[];
  points: {
    teamIdentifier: string;
    teamId: string | null;
    scorer: Athlete | null;
    assister: Athlete | null;
    scorerName: string | null;
    assisterName: string | null;
  }[];
};

export function summarizeGames(games: Game[], teamId: string | null, opponentId: string | null, category: string) {
  const totals = new Map<string, {
    playerId: string; playerName: string; goals: number; assists: number;
    gamesPlayed: number; estimated: boolean;
  }>();
  const performances = [];
  let unresolved = 0;
  let incomplete = false;
  for (const game of games) {
    const lines = new Map<string, { athlete: Athlete; goals: number; assists: number; present: boolean }>();
    const selected = (side: string | null) => {
      if (!side || (teamId && side !== teamId)) return false;
      const opponent = side === game.teamAId ? game.teamBId : game.teamAId;
      return !opponentId || opponent === opponentId;
    };
    if (!selected(game.teamAId) && !selected(game.teamBId)) continue;
    if (!game.attendanceRecorded) incomplete = true;
    const line = (athlete: Athlete) => {
      const row = lines.get(athlete.id) ?? { athlete, goals: 0, assists: 0, present: false };
      lines.set(athlete.id, row);
      return row;
    };
    for (const entry of game.attendance) {
      if (selected(entry.teamId)) line(entry.athlete).present = true;
    }
    for (const p of game.points) {
      const side = p.teamIdentifier === 'A' ? game.teamAId : p.teamIdentifier === 'B' ? game.teamBId : null;
      if (!selected(side)) continue;
      if (p.scorer) line(p.scorer).goals++;
      else if (p.scorerName?.trim()) unresolved++;
      if (p.assister) line(p.assister).assists++;
      else if (p.assisterName?.trim() && p.assisterName.trim().toLowerCase() !== 'unassisted') unresolved++;
    }
    for (const { athlete, goals, assists, present } of lines.values()) {
      const row = totals.get(athlete.id) ?? {
        playerId: athlete.id, playerName: athlete.name, goals: 0, assists: 0, gamesPlayed: 0, estimated: false,
      };
      row.goals += goals;
      row.assists += assists;
      row.gamesPlayed++;
      if (!present) row.estimated = true;
      totals.set(athlete.id, row);
      const value = category === 'assists' ? assists : category === 'combined' ? goals + assists : goals;
      if (value > 0) performances.push({
        playerId: athlete.id, playerName: athlete.name, sessionId: game.id, week: game.week,
        goals, assists, singleGameValue: value,
        opponent: `${game.teamA?.name || game.teamACustomName || 'Team A'} vs ${game.teamB?.name || game.teamBCustomName || 'Team B'}`,
      });
    }
  }
  return {
    unresolved,
    incomplete,
    performances: performances.sort((a, b) => b.singleGameValue - a.singleGameValue),
    stats: Array.from(totals.values(), row => ({
      ...row,
      estimated: incomplete || row.estimated,
      pointsPerGame: row.goals / row.gamesPlayed,
      assistsPerGame: row.assists / row.gamesPlayed,
    })),
  };
}
