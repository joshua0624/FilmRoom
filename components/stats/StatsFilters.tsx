'use client';
import { Search, RotateCcw } from 'lucide-react';
import type { FilmGame } from '@/lib/leaderboard';
export const defaults = {
  search: '',
  team: '',
  opponent: '',
  weeks: [] as number[],
  minimum: '',
  hidden: false,
};
export type Filters = typeof defaults;
export function StatsFilters({
  games,
  filters: f,
  onChange,
  onReset,
  single,
  all,
}: {
  games: FilmGame[];
  filters: Filters;
  onChange: (f: Filters) => void;
  onReset: () => void;
  single: boolean;
  all: boolean;
}) {
  const teams = new Map<string, string>();
  const weeks = new Set<number>();
  for (const g of games) {
    if (g.week) weeks.add(g.week);
    if (g.teamAId)
      teams.set(g.teamAId, (g.teamA?.name || 'Team A') + (all ? ' · ' + g.season.name : ''));
    if (g.teamBId)
      teams.set(g.teamBId, (g.teamB?.name || 'Team B') + (all ? ' · ' + g.season.name : ''));
  }
  const options = [...teams].sort((a, b) => a[1].localeCompare(b[1]));
  const update = (change: Partial<Filters>) => onChange({ ...f, ...change });
  return (
    <div className="stat-controls">
      <div className="stat-fields">
        <label>
          Player
          <div className="stat-search">
            <Search size={16} />
            <input
              type="search"
              placeholder="Find a player"
              value={f.search}
              onChange={(e) => update({ search: e.target.value })}
            />
          </div>
        </label>
        <label>
          Team
          <select value={f.team} onChange={(e) => update({ team: e.target.value })}>
            <option value="">All teams</option>
            {options.map(([id, name]) => (
              <option disabled={id === f.opponent} key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Against
          <select value={f.opponent} onChange={(e) => update({ opponent: e.target.value })}>
            <option value="">All opponents</option>
            {options.map(([id, name]) => (
              <option disabled={id === f.team} key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {!single && (
          <label>
            Min. games
            <input
              type="number"
              min={0}
              step={1}
              placeholder="Any"
              value={f.minimum}
              onChange={(e) => update({ minimum: e.target.value })}
            />
          </label>
        )}
      </div>
      <div className="stat-weeks">
        {!!weeks.size && (
          <div className="week-picks">
            <span className="stamp">Week</span>
            <button aria-pressed={!f.weeks.length} onClick={() => update({ weeks: [] })}>
              All
            </button>
            {[...weeks]
              .sort((a, b) => a - b)
              .map((w) => (
                <button
                  key={w}
                  aria-label={'Week ' + w}
                  aria-pressed={f.weeks.includes(w)}
                  onClick={() =>
                    update({
                      weeks: f.weeks.includes(w) ? f.weeks.filter((n) => n !== w) : [...f.weeks, w],
                    })
                  }
                >
                  {w}
                </button>
              ))}
          </div>
        )}
        {games.some((g) => !g.countTowardsStats) && (
          <label className="flex items-center gap-2 text-sm text-text-secondary">
            <input
              type="checkbox"
              checked={f.hidden}
              onChange={(e) => update({ hidden: e.target.checked })}
            />
            Include hidden games
          </label>
        )}
        <button className="action ml-auto reset-stat" onClick={onReset}>
          <RotateCcw size={14} />
          Reset
        </button>
      </div>
    </div>
  );
}
