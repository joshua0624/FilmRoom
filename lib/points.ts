export type Mark = { version?: number; id: string; timestamp: number; teamIdentifier: string };

export function applyPoint<T extends Mark>(points: T[], change: T | string, create = false): T[] {
  if (typeof change === 'string') return points.filter(p => p.id !== change);
  const current = points.find(p => p.id === change.id);
  if (current && (create || (current.version ?? 0) > (change.version ?? 0))) return points;
  return [...points.filter(p => p.id !== change.id), { ...change, timestamp: Number(change.timestamp) }]
    .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
}

export function score(points: Mark[], through = Infinity) {
  const result = { A: 0, B: 0 };
  for (const { teamIdentifier, timestamp } of points) {
    if (timestamp <= through && (teamIdentifier === 'A' || teamIdentifier === 'B')) result[teamIdentifier]++;
  }
  return result;
}

export const DUPLICATE_WINDOW = 10;

export function isTracking(lastScoredAt: Date | null, now = Date.now()) {
  return !!lastScoredAt && now - lastScoredAt.getTime() < 15 * 60_000;
}
