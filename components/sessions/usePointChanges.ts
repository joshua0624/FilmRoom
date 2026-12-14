import { useCallback, type Dispatch, type SetStateAction } from 'react';
import { applyPoint, type Mark } from '@/lib/points';

// The HTTP response and the room broadcast can arrive in either order.
export function usePointChanges<S extends { points: Mark[] }>(
  setSession: Dispatch<SetStateAction<S | null>>
) {
  const change = useCallback((point: S['points'][number] | string, create = false) => {
    setSession(prev => prev && { ...prev, points: applyPoint(prev.points, point, create) });
  }, [setSession]);
  const created = useCallback((point: S['points'][number]) => change(point, true), [change]);
  const updated = useCallback((point: S['points'][number]) => change(point), [change]);
  const deleted = useCallback((id: string) => change(id), [change]);
  return { created, updated, deleted };
}
