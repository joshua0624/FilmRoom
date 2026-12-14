'use client';
import Link from 'next/link';
import { ArrowUpRight, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLeague } from '@/contexts/LeagueContext';
import { summarizeGames } from '@/lib/stats';
import { clock, replay, position } from '@/lib/film';
import { score } from '@/lib/points';
import { playerClips, type FilmGame } from '@/lib/leaderboard';
import { HighlightReel } from './sessions/HighlightReel';
import { Poster } from './sessions/Poster';
import { SeasonPicker } from './common/SeasonPicker';
import { SignOutButton } from './auth/SignOutButton';

type Game = FilmGame;
type Point = Game['points'][number];
type Line = ReturnType<typeof summarizeGames>['stats'][number];
type Props = {
  self?: { athleteId: string; name: string } | null;
  profile?: boolean;
  query?: { player?: string; season?: string };
};
function title(g: Game) {
  return (
    (g.teamA?.name || g.teamACustomName || 'Team A') +
    ' vs ' +
    (g.teamB?.name || g.teamBCustomName || 'Team B')
  );
}
function film(g: Game, p?: Point) {
  return '/sessions/' + g.id + (p ? '?t=' + replay(p.timestamp) : '');
}
function dot(g: Game, p: Point) {
  return p.teamIdentifier === 'A' ? g.teamAColor : g.teamBColor;
}
function Totals({ row }: { row?: Line }) {
  return (
    <div className="between mt-5">
      {['Games', 'Goals', 'Assists', 'G + A'].map((label, i) => (
        <div key={label}>
          <div className="stamp">{label}</div>
          <strong className={'text-3xl ' + (i === 3 ? 'text-accent-primary' : '')}>
            {row ? [row.gamesPlayed, row.goals, row.assists, row.goals + row.assists][i] : 0}
          </strong>
        </div>
      ))}
    </div>
  );
}
function Margin({ game: g }: { game: Game }) {
  let lead = 0;
  const end = Math.max(1, Number(g.points.at(-1)?.timestamp || 0));
  const steps = g.points.map((p) => ({
    x: 5 + (Number(p.timestamp) / end) * 390,
    y: (lead += p.teamIdentifier === 'A' ? 1 : -1),
    color: dot(g, p),
  }));
  const scale = 36 / Math.max(2, ...steps.map((s) => Math.abs(s.y)));
  const total = score(g.points);
  return (
    <section className="section">
      <div className="between">
        <h2>Score margin</h2>
        <Link className="action" href={film(g)}>
          {total.A}–{total.B} <ArrowUpRight size={16} />
        </Link>
      </div>
      {steps.length ? (
        <>
          <svg
            viewBox="0 0 400 94"
            className="w-full"
            role="img"
            aria-label={'Score margin over time. ' + title(g) + ' ' + total.A + ' to ' + total.B}
          >
            <path d="M0 47H400" stroke="#284046" strokeDasharray="4 4" />
            <path
              d={'M0 47 ' + steps.map((s) => 'H' + s.x + 'V' + (47 - scale * s.y)).join(' ') + ' H400'}
              stroke="#70e7cf"
              strokeWidth="2"
              fill="none"
            />
            {steps.map((s, i) => (
              <circle key={i} cx={s.x} cy={47 - scale * s.y} r="3.5" fill={s.color} />
            ))}
          </svg>
          <div className="between stamp">
            <span>0:00</span>
            <span>{clock(end)}</span>
          </div>
        </>
      ) : (
        <p>No points recorded yet.</p>
      )}
    </section>
  );
}
export function Overview(props: Props) {
  const { activeLeague, isLoading } = useLeague();
  return (
    <main className="sheet">
      {activeLeague ? (
        <LeagueFilm
          key={activeLeague.id + JSON.stringify(props.query)}
          {...props}
          league={activeLeague}
        />
      ) : isLoading ? (
        'Loading league…'
      ) : (
        <Link className="action" href="/leagues">
          Choose or create a league →
        </Link>
      )}
    </main>
  );
}
function LeagueFilm({ league, self, profile, query }: Props & { league: { id: string; name: string } }) {
  const [reel, setReel] = useState<{
    game?: string;
    clip?: string;
    partner?: string;
    kind?: 'Goal' | 'Assist';
  } | null>(null);
  const [season, setSeason] = useState(query?.season || '');
  const [games, setGames] = useState<Game[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    setFailed(false);
    setGames(null);
    fetch('/api/sessions?detail=film&leagueId=' + league.id + '&season=' + encodeURIComponent(season), {
      signal: c.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!c.signal.aborted) setGames(data);
      })
      .catch(() => {
        if (!c.signal.aborted) setFailed(true);
      });
    return () => c.abort();
  }, [league.id, season]);
  if (failed)
    return (
      <p role="alert">
        Could not load film. <button onClick={() => location.reload()}>Retry</button>
      </p>
    );
  if (!games) return <p className="eyebrow">Loading film…</p>;
  const counted = games.filter((g) => g.countTowardsStats);
  const leaders = summarizeGames(counted, null, null, 'combined').stats.sort(
    (a, b) => b.goals + b.assists - a.goals - a.assists,
  );
  // Use the most recent team for returning players in the career view.
  const colors = new Map<string, string>();
  for (const g of counted) {
    for (const a of g.attendance) {
      if (!colors.has(a.athlete.id))
        colors.set(a.athlete.id, a.teamId === g.teamAId ? g.teamAColor : g.teamBColor);
    }
    for (const p of g.points) {
      for (const athlete of [p.scorer, p.assister]) {
        if (athlete && !colors.has(athlete.id)) colors.set(athlete.id, dot(g, p));
      }
    }
  }
  const id = query?.player || self?.athleteId;
  const row = leaders.find((l) => l.playerId === id);
  const name = row?.playerName || (id === self?.athleteId ? self?.name : null);
  const playerLink = (id: string) =>
    '/profile?player=' + encodeURIComponent(id) + '&season=' + encodeURIComponent(season);
  const board = (
    <section className="section">
      <div className="between mb-4">
        <h2>{profile ? 'Players' : 'League leaders'}</h2>
        <Link href="/stats" className="action">
          View stats ↗
        </Link>
      </div>
      <div className="line stamp">
        <span className="flex-1">Player</span>
        <span className="w-10 text-right">G</span>
        <span className="w-10 text-right">A</span>
        <span className="w-10 text-right">G+A</span>
      </div>
      {leaders.slice(0, profile ? leaders.length : 5).map((l, i) => (
        <Link key={l.playerId} href={playerLink(l.playerId)} className="line">
          <span className="stamp">{String(i + 1).padStart(2, '0')}</span>
          <i className="dot" style={{ background: colors.get(l.playerId) }} />
          <b className="flex-1">{l.playerName}</b>
          <span className="w-10 text-right">{l.goals}</span>
          <span className="w-10 text-right">{l.assists}</span>
          <b className="text-accent-primary w-10 text-right">{l.goals + l.assists}</b>
        </Link>
      ))}
      {!leaders.length && <p className="stamp">No player totals yet.</p>}
    </section>
  );
  if (profile) {
    const highlights = id ? playerClips(counted, id) : [];
    const links = new Map<string, { name: string; goals: number; assists: number }>();
    const appearances = counted.flatMap((g) => {
      const line = summarizeGames([g], null, null, 'combined').stats.find((l) => l.playerId === id);
      if (!line) return [];
      const clips = g.points.filter((p) => p.scorer?.id === id || p.assister?.id === id);
      for (const p of clips) {
        const goal = p.scorer?.id === id;
        const other = goal ? p.assister : p.scorer;
        if (!other || other.id === id) continue;
        const stats = links.get(other.id) || { name: other.name, goals: 0, assists: 0 };
        if (goal) stats.goals++;
        else stats.assists++;
        links.set(other.id, stats);
      }
      return [{ g, line, clips }];
    });
    return (
      <>
        <div className="between flex-wrap mb-3">
          <span className="eyebrow">{league.name} / Profile</span>
          <SignOutButton />
        </div>
        <SeasonPicker leagueId={league.id} value={season} onChange={setSeason} all />
        <div className="split">
          <div>
            <h1 className="text-4xl font-bold">{name || 'Choose a player'}</h1>
            {id && (
              <>
                <Totals row={row} />
                {row?.estimated && (
                  <p className="stamp mt-3">
                    Games played may be incomplete where attendance wasn’t recorded.
                  </p>
                )}
                <section className="section mt-6">
                  <h2>Connections</h2>
                  {[...links]
                    .sort((a, b) => b[1].goals + b[1].assists - a[1].goals - a[1].assists)
                    .map(([key, v]) => (
                      <div key={key} className="line flex-wrap">
                        <Link className="flex-1 font-bold" href={playerLink(key)}>
                          {v.name}
                        </Link>
                        {!!v.goals && (
                          <button
                            className="action min-h-10"
                            aria-label={'Goals assisted by ' + v.name}
                            onClick={() => setReel({ partner: key, kind: 'Goal' })}
                          >
                            <Play size={13} />
                            {v.goals} caught from
                          </button>
                        )}
                        {!!v.assists && (
                          <button
                            className="action min-h-10"
                            aria-label={'Assists thrown to ' + v.name}
                            onClick={() => setReel({ partner: key, kind: 'Assist' })}
                          >
                            <Play size={13} />
                            {v.assists} thrown to
                          </button>
                        )}
                      </div>
                    ))}
                  {!links.size && <p className="stamp mt-3">No paired credits yet.</p>}
                </section>
                <section className="section">
                  <div className="between">
                    <h2>Games & highlights</h2>
                    {!!highlights.length && (
                      <button className="action" onClick={() => setReel({})}>
                        Play reel ▷
                      </button>
                    )}
                    {reel && (
                      <HighlightReel
                        name={name || 'Player'}
                        clips={highlights}
                        initialPartner={reel.partner}
                        initialKind={reel.kind}
                        initialGame={reel.game}
                        initialClip={reel.clip}
                        onClose={() => setReel(null)}
                      />
                    )}
                  </div>
                  {!appearances.length && (
                    <p className="mt-3">No recorded games for this player in this season.</p>
                  )}
                  {appearances.map(({ g, line, clips }) => (
                    <div key={g.id} className="mt-6">
                      <p className="eyebrow">
                        {g.season.name} ·{' '}
                        {g.week ? 'Week ' + g.week : new Date(g.createdAt).toLocaleDateString()}
                      </p>
                      <div className="between flex-wrap py-3">
                        <Link href={film(g)}>
                          <b>{title(g)} ↗</b>
                        </Link>
                        <span className="stamp">
                          {line.goals} G · {line.assists} A
                        </span>
                        {!!clips.length && (
                          <button className="action" onClick={() => setReel({ game: g.id })}>
                            Play game reel ▷
                          </button>
                        )}
                      </div>
                      {clips.map((p) => (
                        <button
                          key={p.id}
                          className="line w-full text-left"
                          onClick={() => setReel({ game: g.id, clip: p.id })}
                        >
                          <Play size={15} />
                          <span className="stamp">{clock(p.timestamp)}</span>
                          {p.scorer?.id === id ? 'Goal' : 'Assist'}
                          <span className="ml-auto stamp">
                            {p.assisterName || '—'} → {p.scorerName || '—'}
                          </span>
                        </button>
                      ))}
                    </div>
                  ))}
                </section>
              </>
            )}
          </div>
          <aside>{board}</aside>
        </div>
      </>
    );
  }
  const game = games.reduce<Game | undefined>(
    (latest, g) => (!latest || position(g.id).at > position(latest.id).at ? g : latest),
    undefined,
  );
  if (!game)
    return (
      <>
        <h1 className="font-bold text-3xl">{league.name}</h1>
        <p className="my-5">No film yet this season.</p>
        <Link href="/sessions" className="action">
          Add a game or browse earlier seasons ↗
        </Link>
      </>
    );
  const saved = position(game.id);
  const tally = { A: 0, B: 0 };
  const plays = game.points
    .map((p) => {
      if (p.teamIdentifier === 'A' || p.teamIdentifier === 'B') tally[p.teamIdentifier]++;
      return { p, result: tally.A + '–' + tally.B };
    })
    .reverse();
  return (
    <>
      <div className="between mb-5">
        <span className="eyebrow">
          {league.name}　/　{game.week ? 'Week ' + game.week : game.season.name}
        </span>
        <Link href="/sessions" className="action">
          All film ↗
        </Link>
      </div>
      <div className="split">
        <div>
          <Link href={film(game)}>
            <Poster game={game} />
            <div className="between my-5">
              <div>
                <p className="eyebrow">
                  {saved.time ? 'Continue watching · ' + clock(saved.time) : 'Latest game'}
                </p>
                <h1 className="mt-1 font-bold text-3xl">{title(game)}</h1>
              </div>
              <span className="action">Open film ↗</span>
            </div>
          </Link>
          <section className="section">
            <div className="between mb-4">
              <h2>Game film</h2>
              <Link href={film(game)} className="action">
                All plays ↗
              </Link>
            </div>
            {plays.slice(0, 6).map(({ p, result }) => (
              <Link className="line" key={p.id} href={film(game, p)}>
                <span className="stamp w-12">{clock(p.timestamp)}</span>
                <i className="dot" style={{ background: dot(game, p) }} />
                <b className="flex-1">{p.scorerName || 'Unassigned'}</b>
                <span className="stamp flex-1">{p.assisterName || '—'}</span>
                {result}
                <Play size={14} />
              </Link>
            ))}
          </section>
          {games.length > 1 && (
            <section className="section">
              <h2>Recent games</h2>
              {games
                .filter((g) => g.id !== game.id)
                .slice(0, 4)
                .map((g) => (
                  <Link className="line" href={film(g)} key={g.id}>
                    {title(g)} <Play size={14} />
                  </Link>
                ))}
            </section>
          )}
        </div>
        <aside>
          <Margin game={game} />
          {self && (
            <section className="section">
              <div className="between">
                <h2>{self.name}</h2>
                <Link href="/profile" className="action">
                  My games ↗
                </Link>
              </div>
              <Totals row={row} />
            </section>
          )}
          {board}
        </aside>
      </div>
    </>
  );
}
