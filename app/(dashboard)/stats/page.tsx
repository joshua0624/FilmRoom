'use client';
import { useEffect, useState, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Navigation } from '@/components/common/Navigation';
import { SeasonPicker } from '@/components/common/SeasonPicker';
import { SignOutButton } from '@/components/auth/SignOutButton';
import { StatsFilters, defaults } from '@/components/stats/StatsFilters';
import { PlayerLeaderboard } from '@/components/stats/PlayerLeaderboard';
import { HighlightReel } from '@/components/sessions/HighlightReel';
import { useLeague } from '@/contexts/LeagueContext';
import { summarizeGames } from '@/lib/stats';
import {
  columns,
  defaultSort,
  gameTitle,
  ranked,
  playerClips,
  type FilmGame,
  type Line,
  type Sort,
} from '@/lib/leaderboard';
import './stats.css';

type League = { id: string; name: string };
export default function StatsPage() {
  const { data, status } = useSession();
  const guest = !!data?.user.isGuest;
  const router = useRouter();
  const { activeLeague } = useLeague();
  const [choice, setChoice] = useState<League | null>(null);
  useEffect(() => {
    if (status === 'unauthenticated') router.replace('/login');
    if (!guest) return;
    try {
      const l = JSON.parse(localStorage.getItem('guest_league') || 'null');
      if (l?.id) {
        setChoice(l);
        const controller = new AbortController();
        fetch('/api/leagues/browse', { signal: controller.signal })
          .then(async (response) => {
            if (!response.ok) return;
            const leagues: League[] = await response.json();
            const updated = leagues.find((entry) => entry.id === l.id);
            if (controller.signal.aborted || !updated) return;
            setChoice(updated);
            localStorage.setItem('guest_league', JSON.stringify(updated));
          })
          .catch(() => {}); // Keep the saved selection while offline.
        return () => controller.abort();
        return;
      }
    } catch {}
    router.replace('/guest');
  }, [guest, status, router]);
  const league = guest ? choice : activeLeague;
  return (
    <>
      {guest ? (
        <nav className="between sheet">
          <Link href="/guest?browse=1" className="brand text-accent-primary">
            FilmRoom
          </Link>
          <span className="stamp">Viewer</span>
          <SignOutButton />
        </nav>
      ) : (
        <Navigation />
      )}
      <main className="sheet stats-page">
        {league && status === 'authenticated' ? (
          <Board key={league.id} league={league} guest={guest} />
        ) : (
          <p className="stamp">Choose a league to view stats.</p>
        )}
      </main>
    </>
  );
}
function Board({ league, guest }: { league: League; guest: boolean }) {
  const [season, setSeason] = useState('');
  const [games, setGames] = useState<FilmGame[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filters, setFilters] = useState(defaults);
  const [single, setSingle] = useState(false);
  const [sort, setSort] = useState<Sort>(defaultSort);
  const [selected, setSelected] = useState<Line | null>(null);
  const [rates, setRates] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setFailed(false);
    setGames(null);
    const params = new URLSearchParams({
      leagueId: league.id,
      season,
      viewMode: 'board',
      includeHidden: 'true',
    });
    fetch('/api/stats?' + params, { signal: c.signal })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!c.signal.aborted) setGames(data);
      })
      .catch(() => {
        if (!c.signal.aborted) setFailed(true);
      });
    return () => c.abort();
  }, [league.id, season, retry]);
  const { team, opponent, weeks, hidden, search, minimum } = filters;
  const filtered = useMemo(
    () =>
      (games || []).filter(
        (g) =>
          (hidden || g.countTowardsStats) &&
          (!weeks.length || weeks.includes(g.week ?? -1)) &&
          (!team || [g.teamAId, g.teamBId].includes(team)) &&
          (!opponent || [g.teamAId, g.teamBId].includes(opponent)),
      ),
    [games, hidden, weeks, team, opponent],
  );
  const { summary, colors, links } = useMemo(() => {
    const summary = summarizeGames(filtered, team, opponent, 'combined');
    const colors = new Map<string, string>(),
      links = new Map<string, string>();
    for (const g of filtered) {
      links.set(g.id, guest ? '/share/' + g.shareToken : '/sessions/' + g.id);
      function tag(id: string | undefined, side: string | null) {
        if (!id || !side || colors.has(id) || (team && team !== side) || opponent === side) return;
        colors.set(id, side === g.teamAId ? g.teamAColor : g.teamBColor);
      }
      for (const a of g.attendance) tag(a.athlete.id, a.teamId);
      for (const p of g.points) {
        const side = p.teamIdentifier === 'A' ? g.teamAId : g.teamBId;
        tag(p.scorer?.id, side);
        tag(p.assister?.id, side);
      }
    }
    return { summary, colors, links };
  }, [filtered, team, opponent, guest]);
  const base = single ? summary.performances.map((l) => ({ ...l, gamesPlayed: 1 })) : summary.stats;
  const rows = ranked(
    base.filter(
      (r) =>
        (single || r.gamesPlayed >= Number(minimum)) &&
        r.playerName.toLowerCase().includes(search.trim().toLowerCase()),
    ),
    sort,
  );
  function reset() {
    setFilters(defaults);
    setSort(defaultSort);
    setRates(false);
  }
  function sortColumn(next: Sort) {
    if (next.key !== 'playerName' && next.key !== 'gamesPlayed') setRates(next.key.endsWith('PerGame'));
    setSort(next);
  }
  function mode(next: boolean) {
    setSingle(next);
    setRates(false);
    setSort(defaultSort);
  }
  function toggleRates(next: boolean) {
    setRates(next);
    const pair = {
      goals: 'goalsPerGame',
      assists: 'assistsPerGame',
      combined: 'combinedPerGame',
      goalsPerGame: 'goals',
      assistsPerGame: 'assists',
      combinedPerGame: 'combined',
    } as const;
    if (sort.key in pair && sort.key.endsWith('PerGame') !== next)
      setSort({ ...sort, key: pair[sort.key as keyof typeof pair] });
  }
  return (
    <>
      <div className="between flex-wrap gap-3 mb-5">
        <div>
          <div className="eyebrow mb-1">{league.name}</div>
          <h1 className="text-3xl font-bold">Player stats</h1>
        </div>
        <SeasonPicker
          leagueId={league.id}
          value={season}
          onChange={(s) => {
            setGames(null);
            setSeason(s);
            reset();
          }}
          all
        />
      </div>
      <div className="between flex-wrap">
        <div className="stats-tabs">
          <button aria-pressed={!single} onClick={() => mode(false)}>
            Leaderboard
          </button>
          <button aria-pressed={single} onClick={() => mode(true)}>
            Single game
          </button>
        </div>
        {guest && !!games?.length && (
          <select
            aria-label="Watch full game"
            className="film-select"
            value=""
            onChange={(e) => {
              if (e.target.value) location.assign('/share/' + encodeURIComponent(e.target.value));
            }}
          >
            <option value="">Watch film</option>
            {games.map((g) => (
              <option key={g.id} value={g.shareToken}>
                {g.season.name} · {g.week ? 'W' + g.week + ' · ' : ''}
                {gameTitle(g)}
              </option>
            ))}
          </select>
        )}
      </div>
      {failed ? (
        <p className="section" role="alert">
          Couldn’t load stats. <button onClick={() => setRetry((x) => x + 1)}>Retry</button>
        </p>
      ) : !games ? (
        <p className="section stamp">Loading stats…</p>
      ) : !games.length ? (
        <div className="section py-10">
          <h2>No games yet</h2>
          <p className="mt-2 text-text-secondary">
            Choose an earlier season or view the career leaderboard.
          </p>
          {season !== 'all' && (
            <button
              className="action mt-5"
              onClick={() => {
                setGames(null);
                setSeason('all');
                reset();
              }}
            >
              View all time ↗
            </button>
          )}
        </div>
      ) : (
        <>
          <StatsFilters
            games={games}
            filters={filters}
            onChange={setFilters}
            onReset={reset}
            single={single}
            all={season === 'all'}
          />
          <div className="between flex-wrap py-4">
            <span className="stamp" aria-live="polite">
              {rows.length} {single ? 'performances' : 'players'} · {filtered.length}{' '}
              {filtered.length === 1 ? 'game' : 'games'}
            </span>
            {!single && (
              <div className="rates-switch">
                <button aria-pressed={!rates} onClick={() => toggleRates(false)}>
                  Totals
                </button>
                <button aria-pressed={rates} onClick={() => toggleRates(true)}>
                  Per game
                </button>
              </div>
            )}
            <span className="stamp sort-hint">
              {columns[sort.key]} {sort.ascending ? '↑' : '↓'}
            </span>
          </div>
          {rows.length ? (
            <div className={single ? 'single' : rates ? 'rates' : 'totals'}>
              <PlayerLeaderboard
                rows={rows}
                sort={sort}
                setSort={sortColumn}
                season={season}
                viewer={guest}
                single={single}
                watch={setSelected}
                colors={colors}
                gameLinks={links}
              />
            </div>
          ) : (
            <p className="section text-text-secondary">
              No matches.{' '}
              <button className="text-accent-primary" onClick={reset}>
                Clear filters
              </button>
            </p>
          )}
          {summary.unresolved > 0 && (
            <p className="mt-4 text-amber-300">
              {summary.unresolved} unmatched credits remain in the game log.
            </p>
          )}
          {!single && (summary.incomplete || summary.stats.some((r) => r.estimated)) && (
            <p className="mt-4 stamp">
              Games played use recorded goals and assists when attendance is missing.
            </p>
          )}
          {selected && (
            <HighlightReel
              name={selected.playerName}
              clips={playerClips(filtered, selected.playerId, team, opponent)}
              initialGame={selected.sessionId}
              onClose={() => setSelected(null)}
            />
          )}
        </>
      )}
    </>
  );
}
