'use client';

import { useEffect, useState } from 'react';

type Season = { id: string; name: string; invite?: string };

export function SeasonPicker({ leagueId, value, onChange, manage = false, all = false }: {
  leagueId?: string; value: string; onChange: (value: string) => void; manage?: boolean; all?: boolean;
}) {
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [admin, setAdmin] = useState(false);
  const [message, setMessage] = useState('');
  const url = `/api/leagues/${leagueId}/seasons`;
  useEffect(() => {
    setSeasons([]);
    setAdmin(false);
    setMessage('');
    if (!leagueId) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!controller.signal.aborted) {
        setSeasons(data.seasons);
        setAdmin(data.admin);
      }
    }).catch(() => { if (!controller.signal.aborted) setMessage('Could not load seasons.'); });
    return () => controller.abort();
  }, [url, leagueId]);

  async function create() {
    const name = prompt('Start a new season? Existing teams, games and stats will stay in their season. Enter the new season name.');
    if (!name?.trim()) return;
    try {
      const result = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }) });
      if (!result.ok) throw new Error((await result.json()).error);
      location.reload();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not start season.'); }
  }

  if (!leagueId) return null;
  return <div className="flex items-center flex-wrap gap-3 mb-4 text-text-primary">
    {seasons.length > 0 && <label>Season
      <select className="ml-2 rounded-md bg-bg-secondary border border-border p-2" value={value}
        onChange={e => onChange(e.target.value)}>
        {seasons.map((s, i) => <option value={i === 0 ? '' : s.id} key={s.id}>{s.name}{!i && ' · Current'}</option>)}
        {all && <option value="all">All time</option>}
      </select>
    </label>}
    {manage && admin && <>
      <button className="text-accent-secondary" onClick={create}>Start season</button>
      {!value && seasons[0]?.invite && <button className="text-accent-secondary" onClick={async () => {
        const link = location.origin + '/login#join=' + seasons[0].invite;
        try { await navigator.clipboard.writeText(link); setMessage('Current player link copied.'); }
        catch { prompt('Copy this player link', link); }
      }}>Copy player link</button>}
    </>}
    {message && <p role="status" className="text-sm text-text-secondary">{message}</p>}
  </div>;
}
