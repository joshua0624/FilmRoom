import { clock } from '@/lib/film';
interface Point {
  id: string;
  timestamp: number;
  teamIdentifier: string;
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

interface TimelineProps {
  points: Point[];
  notes: Note[];
  currentTime: number;
  videoDuration: number;
  teamAColor: string;
  teamBColor: string;
  onSeek: (time: number) => void;
  onPointClick: (timestamp: number) => void;
  onNoteClick: (note: Note) => void;
}

export function Timeline({
  points,
  notes,
  currentTime,
  videoDuration,
  teamAColor,
  teamBColor,
  onPointClick,
  onNoteClick,
  onSeek,
}: TimelineProps) {
  if (!videoDuration) return null;
  const left = (t: number) => Math.min(100, (t / videoDuration) * 100) + '%';
  return (
    <div className="between mt-3">
      <span className="stamp">{clock(currentTime)}</span>
      <div className="relative grow h-11">
        <input
          className="absolute bottom-0 h-5 w-full"
          aria-label="Seek film"
          type="range"
          min={0}
          max={videoDuration}
          step={0.1}
          value={currentTime}
          onChange={(e) => onSeek(Number(e.target.value))}
        />
        {points.map((p) => (
          <button
            key={p.id}
            className="absolute -translate-x-1/2 w-4 h-6"
            style={{ left: left(p.timestamp) }}
            aria-label={'Play point at ' + clock(p.timestamp)}
            onClick={() => onPointClick(p.timestamp)}
          >
            <i
              className="dot"
              style={{ background: p.teamIdentifier === 'A' ? teamAColor : teamBColor }}
            />
          </button>
        ))}
        {notes.map((n) => (
          <button
            key={n.id}
            className="absolute -translate-x-1/2 h-6 text-accent-primary"
            style={{ left: left(n.timestamp) }}
            aria-label={n.title}
            onClick={() => onNoteClick(n)}
          >
            ◆
          </button>
        ))}
      </div>
      <span className="stamp">{clock(videoDuration)}</span>
    </div>
  );
}
