export function videoId(url: string) {
  return url.match(/(?:youtu\.be\/|[?&]v=|\/(?:v|embed|live|shorts)\/)([\w-]{11})(?=[?&#/]|$)/)?.[1];
}
export function clock(t: number) {
  return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
}
export function replay(t: number) {
  return Math.max(0, t - 8);
}
export function position(id: string): { time: number; duration: number; at: number } {
  try {
    const saved = JSON.parse(localStorage.getItem('film:' + id) || 'null');
    if (saved && [saved.time, saved.duration, saved.at].every(Number.isFinite)) return saved;
  } catch {}
  return { time: 0, duration: 0, at: 0 };
}
export function remember(id: string, time: number, duration: number) {
  try {
    localStorage.setItem('film:' + id, JSON.stringify({ time, duration, at: Date.now() }));
  } catch {}
}
