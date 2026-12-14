'use client';

import { useEffect, useRef, useState } from 'react';
import YouTube from 'react-youtube';
import { ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import { clock, videoId } from '@/lib/film';
import { allPlays, reelSelection, type ReelFilters, type Clip } from '@/lib/leaderboard';
import './reel.css';

type Props = {
  name: string;
  clips: Clip[];
  initialPartner?: string;
  initialKind?: Clip['kind'];
  initialGame?: string;
  initialClip?: string;
  onClose: () => void;
};
type Kind = 'All' | 'Goal' | 'Assist';

export function HighlightReel({
  name,
  clips,
  initialGame,
  initialClip,
  initialPartner,
  initialKind,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState<ReelFilters>({
    ...allPlays,
    game: initialGame || '',
    partner: initialPartner || '',
    kind: initialKind || 'All',
  });
  const [selected, setSelected] = useState(initialClip);
  const [auto, setAuto] = useState(true);
  const [lead, setLead] = useState(8);
  const [reload, setReload] = useState(0);
  const [repeat, setRepeat] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const { queue, teams, opponents, weeks, games, kinds, partners, filters } = reelSelection(
    clips,
    selection,
  );
  const { game, kind } = filters;
  const partnerLabel = kind === 'Goal' ? 'Assisted by' : kind === 'Assist' ? 'Thrown to' : 'Teammate';
  function update(change: Partial<ReelFilters>) {
    const resolved = reelSelection(clips, { ...filters, ...change });
    setSelection(resolved.filters);
    setSelected(resolved.queue.some((c) => c.id === clip?.id) ? clip.id : resolved.queue[0]?.id);
  }
  function filterSelect(key: 'team' | 'opponent' | 'week', label: string, choices: Map<string, string>) {
    if (choices.size < 2) return null;
    return (
      <select
        aria-label={label}
        value={filters[key]}
        onChange={(e) => update({ [key]: e.target.value })}
      >
        <option value="">{label}</option>
        {[...choices].map(([id, title]) => (
          <option key={id} value={id}>
            {title}
          </option>
        ))}
      </select>
    );
  }
  const index = Math.max(
    0,
    queue.findIndex((c) => c.id === selected),
  );
  const clip = queue[index];
  const last = index === queue.length - 1;
  const active = useRef<HTMLButtonElement>(null);
  const step = (by: number) => {
    const next = queue[index + by];
    if (next) setSelected(next.id);
  };
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      el.close();
      document.body.style.overflow = before;
    };
  }, []);
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [clip?.id, game, kind, filters.partner, filters.week, filters.team, filters.opponent]);
  function choose(next: Kind) {
    update({ kind: next });
  }
  return (
    <dialog
      ref={dialog}
      className="reel"
      aria-label={name + ' highlights'}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLSelectElement || e.altKey || e.metaKey) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          step(e.key === 'ArrowRight' ? 1 : -1);
        }
      }}
    >
      <header className="between">
        <div>
          <p className="eyebrow">Highlights</p>
          <h2 className="font-bold text-2xl">{name}</h2>
        </div>
        <select aria-label="Choose game" value={game} onChange={(e) => update({ game: e.target.value })}>
          <option value="">All games ({games.size})</option>
          {[...games].map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <button className="reel-close" aria-label="Close highlights" onClick={onClose}>
          <X size={22} />
        </button>
      </header>
      {clip ? (
        <div className="reel-grid">
          <div className="reel-main">
            <ClipPlayer
              key={(videoId(clip.url) ? 'player' : 'missing') + reload}
              reload={() => setReload((v) => v + 1)}
              clip={clip}
              lead={lead}
              repeat={repeat}
              advance={() => {
                if (auto && !last) step(1);
              }}
            />
            <div className="clip-info" aria-live="polite">
              <div className="between">
                <b>
                  <i className="dot mr-2" style={{ background: clip.color }} />
                  {clip.kind}
                  {clip.partner && clip.partner !== 'Unassisted'
                    ? ' ' + (clip.kind === 'Goal' ? 'from' : 'to') + ' ' + clip.partner
                    : ''}
                </b>
                <span className="stamp">{clock(clip.at)}</span>
              </div>
              <p className="stamp mt-1">{clip.game}</p>
            </div>
            <div
              className="reel-deck"
              onTouchStart={(e) => {
                const t = e.touches[0];
                touch.current = { x: t.clientX, y: t.clientY };
              }}
              onTouchCancel={() => {
                touch.current = null;
              }}
              onTouchEnd={(e) => {
                const t = e.changedTouches[0],
                  start = touch.current;
                touch.current = null;
                if (!start) return;
                const dx = t.clientX - start.x;
                if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(t.clientY - start.y) * 1.5)
                  step(dx < 0 ? 1 : -1);
              }}
            >
              <div className="reel-transport">
                <button disabled={!index} onClick={() => step(-1)} aria-label="Previous highlight">
                  <ChevronLeft size={19} />
                  Prev
                </button>
                <button onClick={() => setRepeat((v) => v + 1)} aria-label="Replay highlight">
                  <RotateCcw size={16} />
                  Replay
                </button>
                <button disabled={last} onClick={() => step(1)} aria-label="Next highlight">
                  Next
                  <ChevronRight size={19} />
                </button>
              </div>
              <div className="between py-2 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
                  Auto-next
                </label>
                <label>
                  Lead-in{' '}
                  <select
                    aria-label="Lead-in"
                    value={lead}
                    onChange={(e) => setLead(Number(e.target.value))}
                  >
                    {[5, 8, 15, 30].map((n) => (
                      <option key={n} value={n}>
                        {n}s
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>
          <aside>
            <div className="reel-kinds">
              {(['All', 'Goal', 'Assist'] as const).map((k) => (
                <button
                  key={k}
                  disabled={k !== 'All' && !kinds.has(k)}
                  aria-pressed={kind === k}
                  onClick={() => choose(k)}
                >
                  {k === 'All' ? 'All' : k + 's'}
                </button>
              ))}
              <span className="stamp ml-auto">
                {index + 1}/{queue.length}
              </span>
            </div>
            <div className="reel-filters">
              <div>
                {filterSelect('team', 'All teams', teams)}
                {filterSelect('opponent', 'All opponents', opponents)}
                {filterSelect('week', 'All weeks', weeks)}
              </div>
              <div>
                <label>
                  {partnerLabel}
                  <select
                    value={filters.partner}
                    aria-label={partnerLabel}
                    disabled={!partners.size}
                    onChange={(e) => update({ partner: e.target.value })}
                  >
                    <option value="">{partners.size ? 'Anyone' : 'No paired plays'}</option>
                    {[...partners]
                      .sort((a, b) => a[1].localeCompare(b[1]))
                      .map(([id, title]) => (
                        <option key={id} value={id}>
                          {title}
                        </option>
                      ))}
                  </select>
                </label>
                <button className="action" onClick={() => update(allPlays)}>
                  Reset
                </button>
              </div>
            </div>
            <div className="reel-list">
              {queue.map((c, i) => (
                <button
                  key={c.id}
                  ref={i === index ? active : null}
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => (i === index ? setRepeat((v) => v + 1) : setSelected(c.id))}
                >
                  <span className="stamp">{String(i + 1).padStart(2, '0')}</span>
                  <span>
                    <b>{c.kind}</b>
                    {c.partner && c.partner !== 'Unassisted' && (
                      <span>
                        {c.kind === 'Goal' ? ' from ' : ' to '}
                        {c.partner}
                      </span>
                    )}
                    {!game && <small>{c.game}</small>}
                  </span>
                  <span className="stamp">{clock(c.at)}</span>
                </button>
              ))}
            </div>
          </aside>
        </div>
      ) : (
        <div className="p-6">No highlights in this selection.</div>
      )}
    </dialog>
  );
}

// Keep one iframe mounted. A new play seeks within the current film or loads the next game.
function ClipPlayer({
  clip,
  lead,
  repeat,
  advance,
  reload,
}: {
  clip: Clip;
  lead: number;
  repeat: number;
  advance: () => void;
  reload: () => void;
}) {
  const [player, setPlayer] = useState<YT.Player | null>(null);
  const [stalled, setStalled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [initial] = useState(() => ({
    id: videoId(clip.url),
    opts: {
      width: '100%',
      height: '100%',
      playerVars: { playsinline: 1, autoplay: 1, start: Math.max(0, Math.floor(clip.at - lead)) },
    },
  }));
  const current = useRef(initial.id);
  const next = useRef(advance);
  useEffect(() => {
    next.current = advance;
  }, [advance]);
  const id = videoId(clip.url);
  // A blocked iframe or stalled stream may never emit a YouTube error.
  useEffect(() => {
    setStalled(false);
    let progress = Date.now();
    let previous = -1;
    const timer = setInterval(() => {
      const t = player?.getCurrentTime?.();
      const state = player?.getPlayerState?.();
      if (state === 2 || state === 0 || (state === 1 && t !== undefined && t !== previous)) {
        progress = Date.now();
        previous = t ?? -1;
        setStalled(false);
      } else if (Date.now() - progress > 10000) setStalled(true);
    }, 1000);
    return () => clearInterval(timer);
  }, [player, clip.id, lead, repeat]);
  useEffect(() => {
    setFailed(false);
    if (!player || !player.getCurrentTime) return;
    if (!id) {
      player.pauseVideo();
      return;
    }
    const start = Math.max(0, clip.at - lead);
    if (current.current !== id) {
      current.current = id;
      player.loadVideoById(id, start);
    } else {
      player.seekTo(start, true);
      player.playVideo();
    }
    let started = false;
    const timer = setInterval(() => {
      const t = player.getCurrentTime(),
        state = player.getPlayerState();
      if (state === 1 && t >= start - 3 && t < clip.at + 3) started = true;
      if (started && ((state === 1 && t >= clip.at + 3) || state === 0)) {
        clearInterval(timer);
        player.pauseVideo();
        next.current();
      }
    }, 150);
    return () => clearInterval(timer);
  }, [player, id, clip.id, clip.at, lead, repeat]);
  return (
    <div className="reel-screen">
      {initial.id && (
        <YouTube
          title="Game highlights"
          className="size-full"
          videoId={initial.id}
          opts={initial.opts}
          onReady={(e) => setPlayer(e.target)}
          onError={() => {
            current.current = undefined;
            setFailed(true);
          }}
        />
      )}
      {!id && (
        <p role="status" className="p-3 text-sm">
          Film unavailable. Choose another play.
        </p>
      )}
      {id && (failed || stalled) && (
        <p role="status" className="between flex-wrap p-3 text-sm">
          {failed ? 'Film unavailable.' : 'Playback stalled?'}
          <button className="action" onClick={reload}>
            Retry
          </button>
          <a
            className="action"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => player?.pauseVideo?.()}
            href={
              'https://www.youtube.com/watch?v=' +
              id +
              '&t=' +
              Math.max(0, Math.floor(clip.at - lead)) +
              's'
            }
          >
            Open on YouTube ↗
          </a>
        </p>
      )}
    </div>
  );
}
