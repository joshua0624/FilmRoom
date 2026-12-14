'use client';

import { Poster } from './Poster';
import { score, type Mark } from '@/lib/points';
import Link from 'next/link';
import { useState } from 'react';

import { format } from 'date-fns';
import { Trash2, Edit, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { EditSessionWeekModal } from './EditSessionWeekModal';

interface SessionCardProps {
  session: {
    id: string;
    youtubeUrl: string;
    points: Mark[];
    teamAId: string | null;
    teamBId: string | null;
    teamACustomName: string | null;
    teamBCustomName: string | null;
    teamAColor: string;
    teamBColor: string;
    createdAt: string;
    week: number | null;
    countTowardsStats: boolean;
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
  };
  userId?: string;
  isLeagueAdmin?: boolean;
  onDelete?: (sessionId: string) => void;
  onWeekUpdate?: (sessionId: string, week: number | null) => void;
  onToggleStats?: (sessionId: string, countTowardsStats: boolean) => void;
}

export const SessionCard = ({
  session,
  userId,
  isLeagueAdmin,
  onDelete,
  onWeekUpdate,
  onToggleStats,
}: SessionCardProps) => {
  const total = score(session.points);
  const isCreator = userId === session.creator.id;
  const canEdit = isCreator || isLeagueAdmin;
  const [isEditWeekModalOpen, setIsEditWeekModalOpen] = useState(false);
  const [isTogglingStats, setIsTogglingStats] = useState(false);

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();

    if (!confirm('Are you sure you want to delete this session? This action cannot be undone.')) {
      return;
    }

    if (!onDelete) {
      return;
    }

    try {
      const response = await fetch(`/api/sessions/${session.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete session');
      }

      onDelete(session.id);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete session');
    }
  };

  const handleToggleStats = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isTogglingStats) return;

    setIsTogglingStats(true);
    try {
      const newValue = !session.countTowardsStats;
      const response = await fetch(`/api/sessions/${session.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ countTowardsStats: newValue }),
      });

      if (!response.ok) {
        throw new Error('Failed to update session');
      }

      toast.success(newValue ? 'Session will count towards stats' : 'Session hidden from stats');
      onToggleStats?.(session.id, newValue);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update session');
    } finally {
      setIsTogglingStats(false);
    }
  };

  const handleWeekUpdate = (updatedWeek: number | null) => {
    if (onWeekUpdate) {
      onWeekUpdate(session.id, updatedWeek);
    }
  };

  const teamAName = session.teamA?.name || session.teamACustomName || 'Team A';
  const teamBName = session.teamB?.name || session.teamBCustomName || 'Team B';

  return (
    <div className="min-w-0">
      <Link href={'/sessions/' + session.id} aria-label={'Watch ' + teamAName + ' vs ' + teamBName}>
        <Poster game={session} />
        <div className="between py-4 font-bold">
          <span>
            <i className="dot mr-2" style={{ background: session.teamAColor }} />
            {teamAName}
          </span>
          <span className="font-mono shrink-0">
            {total.A}–{total.B}
          </span>
          <span>
            {teamBName}
            <i className="dot ml-2" style={{ background: session.teamBColor }} />
          </span>
        </div>
      </Link>
      <div className="between border-t border-border py-1">
        <span className="stamp">
          {format(new Date(session.createdAt), 'MMM d, yyyy')} · {session._count.points} points
          {!session.countTowardsStats ? ' · Hidden from stats' : ''}
        </span>
        {canEdit && (
          <div className="flex">
            <button
              onClick={handleToggleStats}
              disabled={isTogglingStats}
              className={`p-2 transition-colors rounded-md ${
                session.countTowardsStats
                  ? 'text-text-tertiary hover:text-yellow-500 hover:bg-yellow-500/10'
                  : 'text-yellow-500 hover:text-yellow-400 hover:bg-yellow-500/10'
              }`}
              aria-label={session.countTowardsStats ? 'Hide from stats' : 'Include in stats'}
              title={session.countTowardsStats ? 'Hide from stats' : 'Include in stats'}
              tabIndex={0}
            >
              {session.countTowardsStats ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIsEditWeekModalOpen(true);
              }}
              className="p-2 text-text-tertiary hover:text-blue-500 transition-colors rounded-md hover:bg-blue-500/10"
              aria-label="Edit week and attendance"
              title="Edit week and attendance"
              tabIndex={0}
            >
              <Edit className="w-4 h-4" />
            </button>
            {isLeagueAdmin && onDelete && (
              <button
                onClick={handleDelete}
                className="p-2 text-text-tertiary hover:text-red-500 transition-colors rounded-md hover:bg-red-500/10"
                aria-label="Delete session"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDelete(e as unknown as React.MouseEvent);
                  }
                }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>{' '}
      <EditSessionWeekModal
        isOpen={isEditWeekModalOpen}
        onClose={() => setIsEditWeekModalOpen(false)}
        sessionId={session.id}
        currentWeek={session.week}
        onSuccess={handleWeekUpdate}
      />
    </div>
  );
};
