'use client';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ArrowUpDown, CirclePlay } from 'lucide-react';
import { columns, value, type Column, type Line, type Sort } from '@/lib/leaderboard';
const labels: Record<Column, string> = {
  playerName: 'Player',
  goals: 'G',
  assists: 'A',
  combined: 'G+A',
  gamesPlayed: 'GP',
  goalsPerGame: 'G/GP',
  assistsPerGame: 'A/GP',
  combinedPerGame: 'G+A/GP',
  week: 'Week',
};
export function PlayerLeaderboard({
  rows,
  sort,
  setSort,
  season,
  viewer,
  single,
  watch,
  colors,
  gameLinks,
}: {
  rows: Line[];
  sort: Sort;
  setSort: (s: Sort) => void;
  season: string;
  viewer: boolean;
  single: boolean;
  watch: (p: Line) => void;
  colors: Map<string, string>;
  gameLinks: Map<string, string>;
}) {
  const keys: Column[] = single
    ? ['playerName', 'week', 'goals', 'assists', 'combined']
    : [
        'playerName',
        'gamesPlayed',
        'goals',
        'assists',
        'combined',
        'goalsPerGame',
        'assistsPerGame',
        'combinedPerGame',
      ];
  function header(key: Column) {
    const active = sort.key === key;
    const Icon = active ? (sort.ascending ? ArrowUp : ArrowDown) : ArrowUpDown;
    return (
      <th
        key={key}
        scope="col"
        aria-sort={active ? (sort.ascending ? 'ascending' : 'descending') : 'none'}
      >
        <button
          aria-label={'Sort by ' + columns[key]}
          title={columns[key]}
          onClick={() => setSort({ key, ascending: active ? !sort.ascending : key === 'playerName' })}
        >
          {labels[key]}
          <Icon size={13} />
        </button>
      </th>
    );
  }
  return (
    <div className="rank-scroll" tabIndex={0} aria-label="Player standings">
      <table className="rank-table">
        <thead>
          <tr>{keys.map(header)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const link = '/profile?' + new URLSearchParams({ player: row.playerId, season });
            const name = <b>{row.playerName}</b>;
            return (
              <tr key={row.playerId + ':' + (row.sessionId || '')}>
                <td>
                  <div className="rank-name">
                    <span className="stamp">{i + 1}</span>
                    <i className="dot" style={{ background: colors.get(row.playerId) || '#97b4b9' }} />
                    <div className="grow">
                      {viewer ? name : <Link href={link}>{name}</Link>}
                      {row.sessionId && (
                        <Link className="block stamp" href={gameLinks.get(row.sessionId)!}>
                          {row.opponent} ↗
                        </Link>
                      )}
                    </div>
                    <button
                      disabled={!row.goals && !row.assists}
                      onClick={() => watch(row)}
                      title="Watch highlights"
                      aria-label={'Watch ' + row.playerName + ' highlights'}
                    >
                      <CirclePlay size={19} />
                    </button>
                  </div>
                </td>
                {keys.slice(1).map((k) => (
                  <td key={k} data-active={k === sort.key} title={columns[k]}>
                    {k.endsWith('PerGame')
                      ? Number(value(row, k)).toFixed(2)
                      : k === 'week'
                        ? (row.week ?? '—')
                        : value(row, k)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
