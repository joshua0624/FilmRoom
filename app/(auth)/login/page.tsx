'use client';

import { useEffect, useState } from 'react';
import { signIn, useSession } from 'next-auth/react';

type Roster = {
  name: string; league: { name: string };
  teams: { id: string; name: string; color: string; players: { id: string; name: string }[] }[];
};
const button = 'w-full rounded-md border border-border px-4 py-3 text-left hover:border-accent-primary disabled:opacity-50';
const input = 'w-full rounded-md border border-border bg-bg-primary px-4 py-3';

export default function Login() {
  const { status } = useSession();
  const [invite, setInvite] = useState<string | null>(null);
  const [roster, setRoster] = useState<Roster | null>(null);
  const [team, setTeam] = useState('');
  const [admin, setAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = roster?.teams.find(t => t.id === team);

  useEffect(() => {
    const link = new URLSearchParams(location.hash.slice(1)).get('join');
    if (status === 'loading') return;
    const remembered = localStorage.getItem('filmroom_invite');
    if (link) {
      localStorage.setItem('filmroom_invite', link);
      history.replaceState(null, '', link === remembered ? '/login' : '/login?switch=1');
    }
    if (status === 'authenticated' && !location.search.includes('switch=1')) {
      location.replace('/');
      return;
    }
    setInvite(link || (location.search.includes('switch=1') && remembered) || '');
  }, [status]);

  useEffect(() => {
    if (invite === null) return;
    const controller = new AbortController();
    setBusy(true);
    fetch('/api/roster', { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invite }) }).then(async response => {
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (response.status === 404 && invite) {
        localStorage.removeItem('filmroom_invite');
        setInvite('');
        return;
      }
      if (!response.ok) throw new Error(data.error);
      if (!invite) localStorage.removeItem('filmroom_invite');
      setRoster(data);
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [invite]);

  async function enter(provider: string, credentials: Record<string, string>, destination: string) {
    setError('');
    setBusy(true);
    try {
      const result = await signIn(provider, { ...credentials, redirect: false });
      if (!result?.ok || result.error) throw new Error('Unable to sign in. Check your selection or credentials.');
      localStorage.removeItem('filmroom_active_league');
      location.replace(destination);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again.');
      setBusy(false);
    }
  }

  return <main className="min-h-screen flex items-center justify-center p-5 bg-bg-primary text-text-primary">
    <section className="w-full max-w-md space-y-4 rounded-lg border border-border bg-bg-secondary p-6">
      <h1 className="text-2xl text-accent-primary font-bold">FilmRoom</h1>
      {admin ? <form className="space-y-3" onSubmit={e => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void enter('credentials', { username: String(form.get('username')), password: String(form.get('password')) }, '/');
      }}>
        <h2>Account sign-in</h2>
        <input required className={input} name="username" autoComplete="username" placeholder="Username" />
        <input required type="password" className={input} name="password" autoComplete="current-password" placeholder="Password" />
        <button disabled={busy} className={button}>Sign in</button>
      </form> : roster ? <>
        <p className="text-text-secondary">{roster.league.name} · {roster.name}</p>
        <h2 className="text-xl font-semibold">{selected ? 'Who are you?' : 'Which team are you on?'}</h2>
        {selected ? <>
          <button className="text-accent-secondary" onClick={() => setTeam('')}>← {selected.name} · Change team</button>
          {!selected.players.length && <p>No players added yet.</p>}
          {selected.players.map(p => <button key={p.id} className={button} disabled={busy}
            onClick={() => enter('roster', { invite: invite ?? '', playerId: p.id }, '/')}>{p.name}</button>)}
        </> : roster.teams.map(t => <button className={button} key={t.id} onClick={() => setTeam(t.id)}>
          <span className="inline-block w-3 h-3 rounded-full mr-3" style={{ background: t.color }} />{t.name}
        </button>)}
        {!roster.teams.length && <p>No teams added yet.</p>}
      </> : error ? <button className={button} onClick={() => location.reload()}>Retry loading teams</button> : <p>Loading teams…</p>}
      {error && <p role="alert" className="text-red-400">{error}</p>}
      <button disabled={busy} className={button} onClick={() => enter('credentials',
        { username: 'guest', password: 'guest-mode-access' }, '/guest')}>Continue as a viewer</button>
      <button className="text-sm text-text-secondary" onClick={() => { setAdmin(!admin); setError(''); }}>
        {admin ? 'Back to players' : 'Admin or existing account'}
      </button>
    </section>
  </main>;
}
