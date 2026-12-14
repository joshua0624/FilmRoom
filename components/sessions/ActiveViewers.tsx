'use client';

import { useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';

type Viewer = { userId: string; name: string; tracking: boolean };

export function ActiveViewers({
  sessionId,
  currentUserId,
  socket,
}: {
  sessionId: string;
  currentUserId: string;
  socket: Socket | null;
}) {
  const [viewers, setViewers] = useState<Viewer[]>([]);
  useEffect(() => {
    const polling = process.env.NEXT_PUBLIC_FILM_POLL === '1';
    if (!socket && !polling) return;
    const viewerId = polling ? crypto.randomUUID() : undefined;
    const url = `/api/sessions/${sessionId}/viewers`;
    let id: string | undefined;
    const refresh = async () => {
      if (document.hidden || (!polling && !socket?.connected)) return;
      try {
        const response = await fetch(url);
        if (response.ok) setViewers(await response.json());
      } catch {
        setViewers([]);
      }
    };
    const join = async () => {
      id = viewerId ?? socket?.id;
      if (!id || document.hidden) return;
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ socketId: id }),
      }).catch(() => {});
      await refresh();
    };
    const leave = () => {
      if (id)
        void fetch(url + '?socketId=' + encodeURIComponent(id), {
          method: 'DELETE',
          keepalive: true,
        }).catch(() => {});
      setViewers([]);
    };
    const events = ['point-created', 'point-updated', 'point-deleted'];
    events.forEach((e) => socket?.on(e, refresh));
    socket?.on('connect', join);
    socket?.on('disconnect', leave);
    void join();
    const timer = setInterval(refresh, 5000);
    const heartbeat = setInterval(join, 25000);
    return () => {
      clearInterval(timer);
      clearInterval(heartbeat);
      events.forEach((e) => socket?.off(e, refresh));
      socket?.off('connect', join);
      socket?.off('disconnect', leave);
      leave();
    };
  }, [sessionId, socket]);
  const others = viewers.filter((v) => v.tracking && v.userId !== currentUserId);
  if (!others.length) return null;
  return (
    <span className="tracking-now" title={others.map((v) => v.name).join(', ') + ' tracking'}>
      ● {others.length === 1 ? others[0].name : others.length} tracking
    </span>
  );
}
