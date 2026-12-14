import type { summarizeGames } from './stats';

type Base = Parameters<typeof summarizeGames>[0][number];
export type FilmGame = Omit<Base, 'points'> & {
  youtubeUrl: string;
  teamAColor: string;
  teamBColor: string;
  countTowardsStats: boolean;
  season: { name: string };
  createdAt: string;
  shareToken?: string;
  points: (Base['points'][number] & { id: string; timestamp: number })[];
};
export type Line = {
  playerId: string;
  playerName: string;
  goals: number;
  assists: number;
  gamesPlayed: number;
  sessionId?: string;
  week?: number | null;
  opponent?: string | null;
};
export const columns = {
  playerName: 'Player',
  gamesPlayed: 'Games played',
  goals: 'Goals',
  assists: 'Assists',
  combined: 'Goals + assists',
  goalsPerGame: 'Goals per game',
  assistsPerGame: 'Assists per game',
  combinedPerGame: 'Goals + assists per game',
  week: 'Week',
};
export type Column = keyof typeof columns;
export type Sort = { key: Column; ascending: boolean };
export const defaultSort: Sort = { key: 'goals', ascending: false };
export function value(row: Line, key: Column) {
  const total = row.goals + row.assists;
  switch (key) {
    case 'combined':
      return total;
    case 'goalsPerGame':
      return row.gamesPlayed ? row.goals / row.gamesPlayed : 0;
    case 'assistsPerGame':
      return row.gamesPlayed ? row.assists / row.gamesPlayed : 0;
    case 'combinedPerGame':
      return row.gamesPlayed ? total / row.gamesPlayed : 0;
    case 'week':
      return row.week ?? 0;
    default:
      return row[key];
  }
}
export function ranked(rows: Line[], sort: Sort) {
  return rows.slice().sort((a, b) => {
    const x = value(a, sort.key),
      y = value(b, sort.key);
    const diff = typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y);
    return (
      diff * (sort.ascending ? 1 : -1) ||
      b.goals + b.assists - a.goals - a.assists ||
      a.playerName.localeCompare(b.playerName)
    );
  });
}
export function gameTitle(g: Base) {
  return (
    (g.teamA?.name || g.teamACustomName || 'Team A') +
    ' vs ' +
    (g.teamB?.name || g.teamBCustomName || 'Team B')
  );
}
export type Clip = {
  id: string;
  gameId: string;
  url: string;
  game: string;
  at: number;
  kind: 'Goal' | 'Assist';
  partner: string | null;
  partnerId: string | null;
  teamId: string;
  team: string;
  opponentId: string;
  opponent: string;
  week: number | null;
  season: string;
  color: string;
};
export function playerClips(games: FilmGame[], player: string, team = '', opponent = ''): Clip[] {
  return games.flatMap((g) => {
    const label = [
      g.season.name,
      g.week ? 'W' + g.week : new Date(g.createdAt).toLocaleDateString('en-US'),
      gameTitle(g),
    ].join(' · ');
    return g.points
      .flatMap((p): Clip[] => {
        const a = p.teamIdentifier === 'A';
        const side = a ? g.teamAId : g.teamBId;
        if (!side || (team && side !== team) || (opponent && opponent !== (a ? g.teamBId : g.teamAId)))
          return [];
        const goal = p.scorer?.id === player;
        if (!goal && p.assister?.id !== player) return [];
        return [
          {
            id: p.id,
            gameId: g.id,
            url: g.youtubeUrl,
            game: label,
            at: Number(p.timestamp),
            kind: goal ? 'Goal' : 'Assist',
            partner: goal
              ? p.assisterName || p.assister?.name || null
              : p.scorerName || p.scorer?.name || null,
            partnerId: (goal ? p.assister : p.scorer)?.id ?? null,
            teamId: side,
            team: (a ? g.teamA : g.teamB)?.name || (a ? g.teamACustomName : g.teamBCustomName) || 'Team',
            opponentId:
              (a ? g.teamBId : g.teamAId) || 'custom:' + (a ? g.teamBCustomName : g.teamACustomName),
            opponent:
              (a ? g.teamB : g.teamA)?.name || (a ? g.teamBCustomName : g.teamACustomName) || 'Opponent',
            week: g.week,
            season: g.season.name,
            color: a ? g.teamAColor : g.teamBColor,
          },
        ];
      })
      .sort((a, b) => a.at - b.at);
  });
}

export type ReelFilters = {
  team: string;
  opponent: string;
  week: string;
  game: string;
  kind: 'All' | Clip['kind'];
  partner: string;
};
export const allPlays: ReelFilters = {
  team: '',
  opponent: '',
  week: '',
  game: '',
  kind: 'All',
  partner: '',
};

// Resolve each selection against the available plays so changing games never leaves a dead end.
export function reelSelection(clips: Clip[], filters: ReelFilters) {
  let scope = clips;
  const multiSeason = new Set(clips.map((c) => c.season)).size > 1;
  const teamLabel = (c: Clip, label: string) => (multiSeason ? label + ' · ' + c.season : label);
  function narrow(value: string, key: (c: Clip) => string) {
    if (!value) return '';
    const matching = scope.filter((c) => key(c) === value);
    if (!matching.length) return '';
    scope = matching;
    return value;
  }
  const teams = new Map(scope.map((c) => [c.teamId, teamLabel(c, c.team)]));
  const team = narrow(filters.team, (c) => c.teamId);
  const opponents = new Map(scope.map((c) => [c.opponentId, teamLabel(c, c.opponent)]));
  const opponent = narrow(filters.opponent, (c) => c.opponentId);
  const weeks = new Map(
    scope
      .slice()
      .sort((a, b) => (a.week ?? Infinity) - (b.week ?? Infinity))
      .map((c) => [String(c.week), c.week ? 'Week ' + c.week : 'Unscheduled']),
  );
  const week = narrow(filters.week, (c) => String(c.week));
  const games = new Map(scope.map((c) => [c.gameId, c.game]));
  const game = narrow(filters.game, (c) => c.gameId);
  const kinds = new Set(scope.map((c) => c.kind));
  const kind = filters.kind !== 'All' && kinds.has(filters.kind) ? filters.kind : 'All';
  if (kind !== 'All') scope = scope.filter((c) => c.kind === kind);
  const partners = new Map<string, string>();
  for (const c of scope)
    if (c.partnerId && c.partner && !partners.has(c.partnerId)) partners.set(c.partnerId, c.partner);
  const partner = narrow(filters.partner, (c) => c.partnerId || '');
  return {
    queue: scope,
    teams,
    opponents,
    weeks,
    games,
    kinds,
    partners,
    filters: { team, opponent, week, game, kind, partner } as ReelFilters,
  };
}
