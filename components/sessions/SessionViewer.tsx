'use client';

import { usePointChanges } from './usePointChanges';

import { useEffect, useState, useRef } from 'react';
import YouTube, { YouTubeProps } from 'react-youtube';
import { io, Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { NotesPanel } from './NotesPanel';
import { GameHistory } from './GameHistory';
import { PointsList } from './PointsList';
import { CreatePointModal } from './CreatePointModal';
import { CreateNoteModal } from './CreateNoteModal';
import { ActiveViewers } from './ActiveViewers';
import { Timeline } from './Timeline';
import { SessionSkeleton } from '../common/SkeletonLoader';

import { score } from '@/lib/points';
import { videoId, clock, position, remember, replay } from '@/lib/film';
import {
  Maximize,
  Minimize,
  Play,
  Pause,
  Rewind,
  FastForward,
  List,
  SlidersHorizontal,
  NotebookPen,
  Plus,
  Share2,
} from 'lucide-react';
import { Modal } from '../common/Modal';

interface Team {
  id: string;
  name: string;
  color: string;
  players?: Array<{
    id: string;
    name: string;
  }>;
}

interface Point {
  scorerId?: string;
  assisterId?: string;
  version: number;
  id: string;
  timestamp: number;
  teamId: string | null;
  teamIdentifier: string;
  scorerName: string | null;
  assisterName: string | null;
  notes: string | null;
  markedBy: {
    id: string;
    username: string;
  };
  createdAt: string;
}

interface Note {
  id: string;
  sessionId: string;
  timestamp: number;
  title: string;
  content: string;
  visibility: 'PUBLIC' | 'TEAM_ONLY';
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  createdBy: {
    id: string;
    username: string;
  };
}

interface FilmSession {
  ticket: { sessionId: string; contributor: boolean; expires: number; mac: string };
  id: string;
  youtubeUrl: string;
  teamAId: string | null;
  teamBId: string | null;
  teamACustomName: string | null;
  teamBCustomName: string | null;
  teamAColor: string;
  teamBColor: string;
  shareToken: string;
  leagueId: string;
  teamA: Team | null;
  teamB: Team | null;
  creator: {
    id: string;
    username: string;
  };
  points: Point[];
  notes: Note[];
}
const polling = process.env.NEXT_PUBLIC_FILM_POLL === '1';
const opts = { width: '100%', height: '100%', playerVars: { playsinline: 1, fs: 0 } };
type Props = { sessionId?: string; userId: string; shareToken?: string };
export function SessionViewer({ sessionId, userId, shareToken }: Props) {
  const [game, setGame] = useState<FilmSession | null>(null);
  const [error, setError] = useState('');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [offline, setOffline] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);
  const [left, setLeft] = useState(false);
  const [sync, setSync] = useState(true);
  const [panel, setPanel] = useState<'A' | 'B' | 'settings' | 'log' | 'note' | null>(null);
  const [stamp, setStamp] = useState(0);
  const [notes, setNotes] = useState(false);
  const player = useRef<YT.Player | null>(null);
  const resume = useRef(false);
  const manual = useRef(0);
  const following = useRef(false);
  const blocked = useRef(false);
  const { created, updated, deleted } = usePointChanges(setGame);
  const url = shareToken ? '/api/sessions/share/' + shareToken : '/api/sessions/' + sessionId;
  const readOnly = !!shareToken;

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const room = polling ? null : io();
    setSocket(room);
    let loaded = false;
    async function load() {
      try {
        const response = await fetch(url, { signal });
        if (!response.ok) throw new Error('This game is unavailable or you do not have access.');
        const data = await response.json();
        if (signal.aborted) return;
        setGame({
          ...data,
          points: data.points.map((p: Point) => ({ ...p, timestamp: Number(p.timestamp) })),
        });
        const initial = !loaded;
        loaded = true;
        setOffline(false);
        if (room?.connected) room.emit('join-session', data.ticket);
        if (!readOnly && initial) {
          const check = await fetch('/api/leagues/' + data.leagueId + '/check-admin', { signal });
          if (check.ok) setAdmin((await check.json()).isAdmin);
        }
      } catch (e) {
        if (loaded && !signal.aborted) setOffline(true);
        if (!signal.aborted && !loaded) setError(e instanceof Error ? e.message : 'Could not load game');
      }
    }
    void load();
    if (!room) {
      let busy = false;
      const refresh = async () => {
        if (busy || !loaded || document.hidden || document.querySelector('[role=dialog]')) return;
        busy = true;
        try { await load(); } finally { busy = false; }
      };
      const timer = setInterval(refresh, 8000);
      document.addEventListener('visibilitychange', refresh);
      return () => {
        controller.abort();
        clearInterval(timer);
        document.removeEventListener('visibilitychange', refresh);
      };
    }
    room.on('connect', () => {
      setOffline(false);
      if (loaded) void load();
    });
    room.on('connect_error', () => setOffline(true));
    room.on('disconnect', () => setOffline(true));
    room.on('point-created', created);
    room.on('point-updated', updated);
    room.on('point-deleted', deleted);
    room.on('notes-changed', async () => {
      const res = await fetch(readOnly ? url : url + '/notes', { signal }).catch(() => null);
      if (!res?.ok) return;
      const data = await res.json();
      setGame((g) => g && { ...g, notes: readOnly ? data.notes : data });
    });
    room.on('playback-sync', ({ time, playing }) => {
      const p = player.current;
      if (!p || blocked.current || Date.now() - manual.current < 2000) return;
      if (Math.abs(p.getCurrentTime() - time) > 1) p.seekTo(time, true);
      if ((p.getPlayerState() === 1) !== playing) {
        following.current = true;
        if (playing) p.playVideo();
        else p.pauseVideo();
      }
    });
    return () => {
      controller.abort();
      room.removeAllListeners();
      room.disconnect();
    };
  }, [url, readOnly, created, updated, deleted]);
  useEffect(() => {
    blocked.current = !sync || !!panel;
  }, [sync, panel]);
  useEffect(() => {
    try {
      setLeft(localStorage.getItem('rail-left') === 'yes');
    } catch {}
    const change = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  useEffect(() => {
    if (!ready || !game?.id) return;
    const id = game.id;
    let saved = -1;
    const tick = setInterval(() => {
      const p = player.current;
      if (!p) return;
      const t = p.getCurrentTime(),
        d = p.getDuration();
      if (!Number.isFinite(t) || !d) return;
      setTime(t);
      setDuration(d);
      if (p.getPlayerState() === 1 && saved !== Math.floor(t)) {
        remember(id, t, d);
        saved = Math.floor(t);
      }
    }, 250);
    return () => clearInterval(tick);
  }, [ready, game?.id]);
  function toggleFull() {
    if (full) {
      if (document.fullscreenElement) void document.exitFullscreen();
      setFull(false);
    } else {
      setFull(true);
      document.documentElement.requestFullscreen?.().catch(() => {
        /* use the viewport layout */
      });
    }
  }
  const onReady: YouTubeProps['onReady'] = ({ target: p }) => {
    player.current = p;
    setReady(true);
    const params = new URLSearchParams(location.search);
    const t = params.has('t') ? Number(params.get('t')) : position(game!.id).time;
    if (Number.isFinite(t) && t >= 0 && (t || params.has('t'))) {
      manual.current = Date.now();
      p.seekTo(t, true);
      if (params.has('t')) p.playVideo();
    }
  };
  const onState: YouTubeProps['onStateChange'] = ({ data, target }) => {
    setPlaying(data === 1);
    if (data !== 1 && data !== 2) return;
    if (following.current) {
      following.current = false;
      return;
    }
    if (!readOnly && sync && socket?.connected)
      socket.emit('playback-update', { sessionId, time: target.getCurrentTime(), playing: data === 1 });
  };
  function seek(t: number, play = false) {
    const p = player.current;
    if (!p) return;
    manual.current = Date.now();
    p.seekTo(Math.max(0, Math.min(duration || Infinity, t)), true);
    if (play) {
      setPanel(null);
      p.playVideo();
    }
  }
  function toggle() {
    if (playing) player.current?.pauseVideo();
    else player.current?.playVideo();
  }
  function mark(side: 'A' | 'B' | 'note') {
    const p = player.current;
    if (readOnly || !p || panel) return;
    blocked.current = true;
    resume.current = p.getPlayerState() === 1;
    setStamp(p.getCurrentTime());
    p.pauseVideo();
    setPanel(side);
  }
  function close() {
    setPanel(null);
    if (resume.current) player.current?.playVideo();
    resume.current = false;
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat ||
        panel ||
        document.querySelector('[role=dialog]') ||
        (e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')
      )
        return;
      if (e.key === ' ' && (e.target as HTMLElement)?.closest('button,a')) return;
      switch (e.key.toLowerCase()) {
        case '1':
          mark('A');
          break;
        case '2':
          mark('B');
          break;
        case 'n':
          mark('note');
          break;
        case ' ':
          toggle();
          break;
        case 'arrowleft':
          seek(time - 5);
          break;
        case 'arrowright':
          seek(time + 5);
          break;
        case 'f':
          toggleFull();
          break;
        case 'escape':
          if (full) toggleFull();
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  if (error) return <p role="alert">{error}</p>;
  if (!game) return <SessionSkeleton />;
  const { teamA, teamB, teamACustomName, teamBCustomName, teamAColor, teamBColor, points } = game;
  const teams = { teamA, teamB, teamACustomName, teamBCustomName, teamAColor, teamBColor };
  const names = {
    A: teamA?.name || teamACustomName || 'Team A',
    B: teamB?.name || teamBCustomName || 'Team B',
  };
  const colors = { A: teamAColor, B: teamBColor };
  const total = score(points),
    now = score(points, time);
  const id = videoId(game.youtubeUrl);
  const jump = (t: number) => seek(replay(t), true);
  const share = async () => {
    const link = location.origin + '/share/' + game.shareToken;
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Viewer link copied');
    } catch {
      prompt('Copy viewer link', link);
    }
  };
  const log = (
    <div>
      <div className="between mb-3">
        <button className={!notes ? 'action' : ''} onClick={() => setNotes(false)}>
          Game log · {points.length}
        </button>
        <button className={notes ? 'action' : ''} onClick={() => setNotes(true)}>
          Notes · {game.notes.length}
        </button>
      </div>
      {notes ? (
        <NotesPanel
          notes={game.notes}
          userId={userId}
          readOnly={readOnly}
          isLeagueAdmin={admin}
          onNoteClick={(t) => seek(Number(t), true)}
          onNoteUpdated={(note) =>
            setGame((g) => g && { ...g, notes: g.notes.map((n) => (n.id === note.id ? note : n)) })
          }
          onNoteDeleted={(id) =>
            setGame((g) => g && { ...g, notes: g.notes.filter((n) => n.id !== id) })
          }
        />
      ) : (
        <>
          {!readOnly && (
            <GameHistory id={game.id} names={[names.A, names.B]} socket={socket} onRestore={updated} />
          )}
          <PointsList
            {...teams}
            points={points}
            readOnly={readOnly}
            onPointClick={jump}
            onPointUpdated={updated}
            onPointDeleted={deleted}
          />
        </>
      )}
    </div>
  );
  return (
    <div className={'review ' + (full ? 'immersive ' : '') + (left ? 'southpaw' : '')}>
      <div className="match between mb-4 flex-wrap">
        <h1 className="flex gap-3 items-center font-bold text-xl">
          <i className="dot" style={{ background: teamAColor }} />
          {names.A} {total.A} – {total.B} {names.B}
          <i className="dot" style={{ background: teamBColor }} />
        </h1>
        <div className="flex gap-5">
          {offline && <span>Reconnecting…</span>}
          {!readOnly && (
            <button className="action" onClick={share}>
              <Share2 size={15} />
              Share
            </button>
          )}
          <button className="action" onClick={toggleFull}>
            <Maximize size={16} />
            Fullscreen
          </button>
        </div>
      </div>
      <div className="stage">
        <div className="transport">
          <button aria-label={full ? 'Exit fullscreen' : 'Enter fullscreen'} onClick={toggleFull}>
            {full ? <Minimize /> : <Maximize />}
          </button>
          <button aria-label="Open game log" onClick={() => setPanel('log')}>
            <List />
          </button>
          <button aria-label="Playback settings" onClick={() => setPanel('settings')}>
            <SlidersHorizontal />
          </button>
          <button
            aria-label={playing ? 'Pause' : 'Play'}
            disabled={!ready}
            className="text-accent-primary"
            onClick={toggle}
          >
            {playing ? <Pause /> : <Play fill="currentColor" />}
          </button>
          <button aria-label="Back 5 seconds" disabled={!ready} onClick={() => seek(time - 5)}>
            <Rewind />
          </button>
          <button aria-label="Forward 5 seconds" disabled={!ready} onClick={() => seek(time + 5)}>
            <FastForward />
          </button>
        </div>
        <div className="picture">
          {id && !failed ? (
            <YouTube
              className="size-full"
              videoId={id}
              opts={opts}
              onReady={onReady}
              onStateChange={onState}
              onError={() => {
                setReady(false);
                player.current = null;
                setFailed(true);
              }}
            />
          ) : (
            <div className="m-auto text-center">
              Film unavailable.{' '}
              {id && (
                <button className="action mx-auto" onClick={() => setFailed(false)}>
                  Retry
                </button>
              )}
            </div>
          )}
        </div>
        <div className="scoring">
          {offline && full && <small>Offline</small>}
          {!readOnly && <ActiveViewers socket={socket} sessionId={game.id} currentUserId={userId} />}
          <strong className="font-mono" title="Score at playhead">
            <span style={{ color: 'color-mix(in srgb,' + teamAColor + ' 65%,white)' }}>{now.A}</span>–
            <span style={{ color: 'color-mix(in srgb,' + teamBColor + ' 65%,white)' }}>{now.B}</span>
          </strong>
          {!readOnly && (
            <>
              {(['A', 'B'] as const).map((side) => (
                <button
                  key={side}
                  aria-label={names[side] + ' scored'}
                  disabled={!ready}
                  onClick={() => mark(side)}
                  style={{ background: 'color-mix(in srgb,' + colors[side] + ' 22%,#0a171b)' }}
                >
                  <Plus style={{ color: 'color-mix(in srgb,' + colors[side] + ' 70%,white)' }} />
                  {names[side]}
                </button>
              ))}
              <button className="text-accent-primary" disabled={!ready} onClick={() => mark('note')}>
                <NotebookPen />
                Note
              </button>
            </>
          )}
        </div>
      </div>
      {!full && (
        <>
          <Timeline
            points={points}
            notes={game.notes}
            currentTime={time}
            videoDuration={duration}
            teamAColor={teamAColor}
            teamBColor={teamBColor}
            onSeek={seek}
            onPointClick={jump}
            onNoteClick={(n) => seek(Number(n.timestamp), true)}
          />
          <div className="split mt-6">
            {log}
            <aside>
              <div className="between mb-4">
                <span className="eyebrow">At {clock(time)}</span>
                <strong>
                  {names.A} {now.A} – {now.B} {names.B}
                </strong>
              </div>
            </aside>
          </div>
        </>
      )}
      <Modal isOpen={panel === 'settings'} title="Playback" onClose={close}>
        {!polling && <label className="line">
          <input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} />
          Sync playback with others
        </label>}
        <label className="line">
          <input
            type="checkbox"
            checked={left}
            onChange={(e) => {
              setLeft(e.target.checked);
              try {
                localStorage.setItem('rail-left', e.target.checked ? 'yes' : 'no');
              } catch {}
            }}
          />
          Left-handed controls
        </label>
        <p className="stamp mt-4">
          Space · Play / pause
          <br />← → · Skip 5 seconds
          <br />F · Fullscreen
          {!readOnly && (
            <>
              <br />1 / 2 · Score
              <br />N · Note
            </>
          )}
        </p>
      </Modal>
      {panel === 'log' && (
        <Modal isOpen title="Game film" onClose={close} maxWidth="780px">
          {log}
        </Modal>
      )}
      {(panel === 'A' || panel === 'B') && (
        <CreatePointModal
          isOpen
          {...teams}
          sessionId={game.id}
          timestamp={stamp}
          initialTeamIdentifier={panel}
          onClose={close}
          onSuccess={created}
        />
      )}
      {panel === 'note' && (
        <CreateNoteModal
          isOpen
          sessionId={game.id}
          timestamp={stamp}
          onClose={close}
          onSuccess={(note) =>
            setGame(
              (g) =>
                g && {
                  ...g,
                  notes: [...g.notes.filter((n) => n.id !== note.id), note].sort(
                    (a, b) => a.timestamp - b.timestamp,
                  ),
                },
            )
          }
        />
      )}
    </div>
  );
}
