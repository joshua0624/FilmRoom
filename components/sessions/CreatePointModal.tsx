'use client';

import { useState } from 'react';
import { clock } from '@/lib/film';
import type { GamePoint } from './PointsList';
import { Modal } from '@/components/common/Modal';

interface Team {
  id: string;
  name: string;
  color: string;
  players?: Array<{
    athleteId?: string;
    id: string;
    name: string;
  }>;
}

interface CreatePointModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
  timestamp: number;
  teamA: Team | null;
  teamB: Team | null;
  teamACustomName: string | null;
  teamBCustomName: string | null;

  initialTeamIdentifier?: 'A' | 'B';
  onSuccess: (point: GamePoint) => void;
}

export const CreatePointModal = ({
  isOpen,
  onClose,
  sessionId,
  timestamp,
  teamA,
  teamB,
  teamACustomName,
  teamBCustomName,

  initialTeamIdentifier = 'A',
  onSuccess,
}: CreatePointModalProps) => {
  const teamIdentifier = initialTeamIdentifier;
  const [scorerId, setScorerId] = useState('');
  const [assisterId, setAssisterId] = useState('');
  const [notes, setNotes] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [duplicate, setDuplicate] = useState<{
    id: string;
    timestamp: number;
    markedBy: { username: string };
  } | null>(null);

  const [assist, setAssist] = useState(false);
  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setError(null);

    if (timestamp === undefined || timestamp < 0 || isNaN(timestamp)) {
      setError('Invalid timestamp. Please try marking the point again.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`/api/sessions/${sessionId}/points`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          timestamp: Number(timestamp),
          confirmDuplicateId: duplicate?.id,
          teamIdentifier,
          scorerId: scorerId || null,
          assisterId: assisterId || null,
          notes: notes || null,
        }),
      });

      if (response.status === 409) {
        const conflict = await response.json();
        if (!conflict.duplicate) throw new Error(conflict.error || 'Point changed. Try again.');
        setDuplicate(conflict.duplicate);
        return;
      }
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to create point');
      }

      const data = await response.json();

      onSuccess(data);

      onClose();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An error occurred';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const team = teamIdentifier === 'A' ? teamA : teamB;
  const name =
    team?.name ||
    (teamIdentifier === 'A' ? teamACustomName : teamBCustomName) ||
    'Team ' + teamIdentifier;
  const roster = [...(team?.players || [])]
    .filter((p) => p.athleteId)
    .sort((a, b) => a.name.localeCompare(b.name));
  const label = (id: string) => roster.find((p) => p.athleteId === id)?.name || '—';
  return (
    <Modal
      drawer
      isOpen={isOpen}
      title={name + ' · ' + clock(timestamp)}
      onClose={() => {
        if (!isLoading) onClose();
      }}
      maxWidth="430px"
    >
      <form onSubmit={handleSubmit}>
        <fieldset disabled={isLoading} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="pick"
              aria-pressed={!assist}
              onClick={() => setAssist(false)}
            >
              Goal · {label(scorerId)}
            </button>
            <button type="button" className="pick" aria-pressed={assist} onClick={() => setAssist(true)}>
              Assist · {label(assisterId)}
            </button>
          </div>
          <div className="roster-grid grid grid-cols-2 gap-1">
            {roster.map((p) => (
              <button
                type="button"
                key={p.id}
                className="pick"
                aria-pressed={p.athleteId === (assist ? assisterId : scorerId)}
                disabled={assist && scorerId === p.athleteId}
                onClick={() => {
                  if (assist) setAssisterId(p.athleteId!);
                  else {
                    setScorerId(p.athleteId!);
                    if (assisterId === p.athleteId) setAssisterId('');
                    setAssist(true);
                  }
                }}
              >
                {p.name}
              </button>
            ))}
            <button
              type="button"
              className="pick text-text-secondary"
              onClick={() => {
                if (assist) setAssisterId('');
                else {
                  setScorerId('');
                  setAssist(true);
                }
              }}
            >
              {assist ? 'No assist' : 'Unknown scorer'}
            </button>
          </div>
          <details>
            <summary className="text-sm text-text-secondary cursor-pointer">Add point note</summary>
            <textarea
              className="w-full p-2 bg-bg-primary"
              aria-label="Point note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </details>
          {error && <p role="alert">{error}</p>}
          {duplicate && (
            <p role="alert" className="text-amber-300">
              {duplicate.markedBy.username} logged a point for {name} at {clock(duplicate.timestamp)}. Is
              this a different point?
            </p>
          )}
          <button type="submit" className="w-full p-3 bg-accent-primary rounded font-bold">
            {isLoading
              ? 'Saving…'
              : duplicate
                ? 'Save separate point'
                : !scorerId && !assisterId
                  ? 'Save without players'
                  : 'Save point'}
          </button>
        </fieldset>
      </form>
    </Modal>
  );
};
