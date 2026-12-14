import { useCallback, useEffect, useState } from 'react';
import { History } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { GamePoint } from './PointsList';

type State = Pick<GamePoint, 'timestamp' | 'teamIdentifier' | 'scorerName' | 'assisterName' | 'notes'>;
type Revision = {
  id: string; pointId: string; actor: { username: string }; action: string; createdAt: string;
  before: State | null; after: State | null; version: number; point: { version: number };
};
const actions: Record<string,string> = {
  baseline: 'recorded a historical point', create: 'recorded', edit: 'edited', remove: 'removed', restore: 'restored',
};

export function GameHistory({ id, names, socket, onRestore }: {
  id: string; names: string[]; socket: Socket | null; onRestore: (point: GamePoint) => void;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Revision[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const url = `/api/sessions/${id}/history`;
  const load = useCallback(async () => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error();
      setRows(await response.json());
    } catch { setError('Could not load game history.'); }
  }, [url]);
  useEffect(() => {
    if (!open) return;
    void load();
    const events = ['point-created', 'point-updated', 'point-deleted', 'connect'];
    events.forEach(e => socket?.on(e, load));
    const timer = !socket ? setInterval(load, 10000) : undefined;
    return () => { clearInterval(timer); events.forEach(e => socket?.off(e, load)); };
  }, [open, socket, load]);

  function describe(p: State) {
    const t = Math.floor(p.timestamp);
    return [`${Math.floor(t / 60)}:${String(t % 60).padStart(2,'0')}`, names[p.teamIdentifier === 'A' ? 0 : 1],
      p.scorerName || 'Unassigned', p.assisterName && 'assisted by ' + p.assisterName, p.notes].filter(Boolean).join(' · ');
  }
  async function restore(row: Revision) {
    if (!confirm('Restore this version of the point? The current version will remain in history.')) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revisionId: row.id, version: row.point.version }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      onRestore(result);
    } catch (e) { setError(e instanceof Error ? e.message : 'Restore failed'); }
    finally { await load(); setBusy(false); }
  }
  return <div className="mb-3">
    <button className="flex items-center gap-2 text-sm text-accent-secondary" aria-expanded={open}
      onClick={() => { setOpen(!open); setError(''); }}><History size={16} /> Game history</button>
    {open && <div className="mt-2 max-h-80 overflow-auto rounded-lg border border-border bg-bg-secondary p-4 text-sm text-text-primary">
      {error && <p role="alert">{error}</p>}
      {!rows.length && !error && <p>No recorded changes yet.</p>}
      {rows.map(r => <div key={r.id} className="py-3 border-b border-border">
        <p>{r.actor.username} {actions[r.action]} · {new Date(r.createdAt).toLocaleString()}</p>
        {r.before && r.after && <p className="text-text-secondary line-through">{describe(r.before)}</p>}
        <p>{describe((r.after ?? r.before)!)}</p>
        {(r.version !== r.point.version || !r.after) &&
          <button disabled={busy} className="text-accent-secondary" onClick={() => restore(r)}>
            {r.after ? 'Restore this version' : 'Restore removed point'}
          </button>}
      </div>)}
    </div>}
  </div>;
}
