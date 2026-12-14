'use client';
import { Play } from 'lucide-react';
import { position, videoId } from '@/lib/film';
export function Poster({ game }: { game: { youtubeUrl: string; id: string } }) {
  const id = videoId(game.youtubeUrl);
  const saved = position(game.id);
  return (
    <div
      className="poster"
      style={{
        backgroundImage: id ? 'url(https://i.ytimg.com/vi/' + id + '/hqdefault.jpg)' : undefined,
      }}
    >
      <Play fill="currentColor" aria-hidden />
      {saved.duration > 0 && (
        <progress aria-label="Watch progress" value={saved.time} max={saved.duration} />
      )}
    </div>
  );
}
