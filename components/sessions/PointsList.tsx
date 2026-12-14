'use client';

import { useState } from 'react';
import { EditPointModal } from './EditPointModal';

interface Team {
  id: string;
  name: string;
  color: string;
  players?: Array<{
    id: string;
    name: string;
  }>;
}

export type GamePoint = Point;
interface Point {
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

interface PointsListProps {
  points: Point[];
  teamA: Team | null;
  teamB: Team | null;
  teamACustomName: string | null;
  teamBCustomName: string | null;
  teamAColor: string;
  teamBColor: string;
  onPointClick: (timestamp: number) => void;
  onPointUpdated: (point: Point) => void;
  onPointDeleted: (pointId: string) => void;
  readOnly?: boolean;
}

export const PointsList = ({
  points,
  teamA,
  teamB,
  teamACustomName,
  teamBCustomName,
  teamAColor,
  teamBColor,
  onPointClick,
  onPointUpdated,
  onPointDeleted,
  readOnly = false,
}: PointsListProps) => {
  const [player, setPlayer] = useState('');
  const players = [...new Set(points.flatMap(p => [p.scorerName, p.assisterName])
    .filter((name): name is string => Boolean(name) && name !== 'Unassisted'))].sort();
  const selected = players.includes(player) ? player : '';
  const [editingPoint, setEditingPoint] = useState<Point | null>(null);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleDelete = async (pointId: string) => {
    if (!confirm('Remove this point? You can restore it from game history.')) {
      return;
    }

    try {
      const sessionId = window.location.pathname.split('/')[2];
      const response = await fetch(
        `/api/sessions/${sessionId}/points/${pointId}`,
        {
          method: 'DELETE',
          headers: { 'If-Match': String(points.find(p => p.id === pointId)?.version) },
        }
      );

      if (!response.ok) {
        throw new Error((await response.json()).error || 'Failed to remove point');
      }

      onPointDeleted(pointId);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete point');
    }
  };

  const getTeamName = (teamIdentifier: string) => {
    if (teamIdentifier === 'A') {
      return teamA?.name || teamACustomName || 'Team A';
    }
    return teamB?.name || teamBCustomName || 'Team B';
  };

  const getTeamColor = (teamIdentifier: string) => {
    return teamIdentifier === 'A' ? teamAColor : teamBColor;
  };

  if (!points.length) return <p className="stamp py-4">No points recorded yet.</p>;
  return (
    <div>
      <select aria-label="Filter goals and assists by player" value={selected}
        onChange={e => setPlayer(e.target.value)}
        className="w-full mb-3 rounded border border-border bg-bg-primary p-2 text-text-primary">
        <option value="">All players</option>
        {players.map(name => <option key={name}>{name}</option>)}
      </select>
      <div className="divide-y divide-border">
        {points
          .filter(p => !selected || p.scorerName === selected || p.assisterName === selected)
          .map((point) => (
            <div
              key={point.id}
              className="flex items-start gap-2 py-3 bg-bg-primary rounded cursor-pointer transition-colors hover:bg-bg-tertiary/50"
              onClick={() => onPointClick(point.timestamp)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPointClick(point.timestamp);
                }
              }}
            >
              <div
                className="w-3 h-3 rounded-full mt-1 flex-shrink-0"
                style={{
                  backgroundColor: getTeamColor(point.teamIdentifier),
                }}
                aria-label={`${getTeamName(point.teamIdentifier)} color`}
              />
              <div className="flex-1">
                <div className="flex items-center flex-wrap gap-2 mb-1">
                  <span className="stamp">
                    {formatTime(point.timestamp)}
                  </span>
                  <span className="text-text-tertiary">•</span>
                  <span className="font-medium text-text-primary">{point.scorerName || 'Unknown'}</span>
                  {point.assisterName && (
                    <>
                      <span className="text-text-secondary text-sm">←</span>
                      <span className="text-text-secondary text-sm">{point.assisterName}</span>
                    </>
                  )}
                </div>
                <p className="text-xs text-text-secondary">Recorded by {point.markedBy.username}</p>
                {point.notes && (
                  <p className="text-sm text-text-secondary mb-1">{point.notes}</p>
                )}
              </div>
              {!readOnly && (
                <div className="flex gap-2" onClick={(e) => e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
                  <button
                    onClick={() => setEditingPoint(point)}
                    className="text-xs text-accent-secondary hover:text-accent-primary transition-colors p-1"
                    aria-label="Edit point"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(point.id)}
                    className="text-xs text-red-500 hover:text-red-400 transition-colors p-1"
                    aria-label="Delete point"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          ))}
      </div>

      {editingPoint && (
        <EditPointModal
          isOpen={true}
          onClose={() => setEditingPoint(null)}
          point={editingPoint}
          teamA={teamA}
          teamB={teamB}
          teamACustomName={teamACustomName}
          teamBCustomName={teamBCustomName}
          teamAColor={teamAColor}
          teamBColor={teamBColor}
          onSuccess={(updatedPoint) => {
            onPointUpdated(updatedPoint);
            setEditingPoint(null);
          }}
        />
      )}
    </div>
  );
};

