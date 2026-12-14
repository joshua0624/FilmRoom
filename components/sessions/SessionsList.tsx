'use client';

import { SeasonPicker } from '@/components/common/SeasonPicker';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { CreateSessionModal } from './CreateSessionModal';
import { SessionCard } from './SessionCard';
import { ListSkeleton } from '@/components/common/SkeletonLoader';
import { Button } from '@/components/common/Button';
import { useLeague } from '@/contexts/LeagueContext';

interface FilmSession {
  id: string;
  youtubeUrl: string;
  points: import('@/lib/points').Mark[];
  teamAId: string | null;
  teamBId: string | null;
  teamACustomName: string | null;
  teamBCustomName: string | null;
  teamAColor: string;
  teamBColor: string;
  createdAt: string;
  week: number | null;
  countTowardsStats: boolean;
  leagueId: string;
  shareToken: string;
  teamA: {
    id: string;
    name: string;
    color: string;
  } | null;
  teamB: {
    id: string;
    name: string;
    color: string;
  } | null;
  creator: {
    id: string;
    username: string;
  };
  _count: {
    points: number;
    notes: number;
  };
}

export const SessionsList = () => {
  const router = useRouter();
  const { data: session } = useSession();
  const { leagues, activeLeague } = useLeague();
  const [season, setSeason] = useState('');
  useEffect(() => setSeason(''), [activeLeague?.id]);
  const [sessions, setSessions] = useState<FilmSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSessions = async (signal?: AbortSignal) => {
    if (!activeLeague) {
      setSessions([]);
      setIsLoading(false);
      return;
    }
    setError(null);
    try {
      setIsLoading(true);
      setSessions([]);
      const response = await fetch(
        `/api/sessions?detail=score&leagueId=${activeLeague.id}&season=${season}`,
        { signal },
      );
      if (!response.ok) {
        throw new Error('Failed to fetch sessions');
      }
      const data = await response.json();
      if (!signal?.aborted) setSessions(data);
    } catch (err) {
      if (!signal?.aborted) setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchSessions(controller.signal);
    return () => controller.abort();
  }, [activeLeague?.id, season]);

  const handleCreateSuccess = (sessionId: string) => {
    router.push(`/sessions/${sessionId}`);
  };

  const handleDelete = (sessionId: string) => {
    setSessions((prevSessions) => prevSessions.filter((s) => s.id !== sessionId));
  };

  const handleWeekUpdate = (sessionId: string, week: number | null) => {
    setSessions((prevSessions) => prevSessions.map((s) => (s.id === sessionId ? { ...s, week } : s)));
  };

  const handleToggleStats = (sessionId: string, countTowardsStats: boolean) => {
    setSessions((prevSessions) =>
      prevSessions.map((s) => (s.id === sessionId ? { ...s, countTowardsStats } : s)),
    );
  };

  const isLeagueAdminForSession = (sessionItem: FilmSession): boolean => {
    const league = leagues.find((l) => l.id === sessionItem.leagueId);
    return league?.creatorId === session?.user?.id;
  };

  if (isLoading) {
    return (
      <div className="px-4 py-6 sm:px-0">
        <ListSkeleton count={5} />
      </div>
    );
  }

  return (
    <div>
      <SeasonPicker leagueId={activeLeague?.id} value={season} onChange={setSeason} />
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-3xl font-semibold text-text-primary">Film library</h2>
        {!season && (
          <Button variant="primary" onClick={() => setIsModalOpen(true)}>
            Add game
          </Button>
        )}
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-500/10 border border-red-500/30 rounded-md text-red-500">
          {error}
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed border-border p-12 text-center">
          <h3 className="text-lg font-medium text-text-primary mb-2">No games yet</h3>
          <p className="text-text-secondary mb-4">
            {season ? 'Choose another season to browse film.' : 'Add a YouTube link to start tracking.'}
          </p>
          {!season && (
            <Button variant="primary" onClick={() => setIsModalOpen(true)}>
              Add game
            </Button>
          )}
        </div>
      ) : (
        <>
          {[...new Set(sessions.map((g) => g.week))]
            .sort((a, b) => (b ?? 0) - (a ?? 0))
            .map((week) => (
              <section className="section" key={week ?? 'other'}>
                <h2 className="mb-4">{week ? 'Week ' + week : 'Unscheduled'}</h2>
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {sessions
                    .filter((g) => g.week === week)
                    .map((sessionItem) => (
                      <SessionCard
                        key={sessionItem.id}
                        session={sessionItem}
                        userId={session?.user?.id}
                        isLeagueAdmin={isLeagueAdminForSession(sessionItem)}
                        onDelete={handleDelete}
                        onWeekUpdate={handleWeekUpdate}
                        onToggleStats={handleToggleStats}
                      />
                    ))}
                </div>
              </section>
            ))}
        </>
      )}

      <CreateSessionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleCreateSuccess}
      />
    </div>
  );
};
