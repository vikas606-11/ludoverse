import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { createGame } from '../../shared/engine';
import { useLocalStore } from './store';
import type { Action, GameState, PlayerSetup } from '../../shared/types';

export interface Controller {
  state: GameState;
  /** seat id of the local human (online) or null when all humans share the device */
  seat: string | null;
  dispatch: (a: Action) => void;
  error?: string;
  offline?: Record<string, boolean>;
  roomCode?: string;
  paused?: boolean;
}

export function useLocalGame(setups: PlayerSetup[]): Controller {
  useState(() => { useLocalStore.getState().init(setups); });
  const state = useLocalStore((s) => s.state) ?? createGame(setups);
  const error = useLocalStore((s) => s.error);
  const dispatch = useLocalStore((s) => s.dispatch);
  return { state, seat: null, dispatch, error };
}

export interface RoomInfo { code: string; started: boolean; seats: { id: string; name: string; connected: boolean; host: boolean }[] }
interface Snapshot { roomId: string; version: number; revision: number; room: RoomInfo; game: GameState | null }
type Ack = { ok: boolean; error?: string; code?: string; token?: string; seat?: string; roomId?: string; snapshot?: Snapshot };
export const SESSION_KEY = 'ludoverse-session-v2';

export function useOnlineGame() {
  const sock = useRef<Socket>();
  const latest = useRef<Snapshot | null>(null);
  const busy = useRef(false);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [seat, setSeat] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const clear = () => { latest.current = null; setRoom(null); setGame(null); setSeat(null); sessionStorage.removeItem(SESSION_KEY); };
  function update(s: Snapshot) {
    const previous = latest.current;
    if (previous && (s.roomId !== previous.roomId || s.version < previous.version)) return;
    latest.current = s; setRoom(s.room);
    if (!previous || previous.revision !== s.revision) setGame(s.game);
  }
  useEffect(() => {
    const s = io({ transports: ['websocket'], reconnection: true });
    sock.current = s;
    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const resume = () => {
      if (!active || !s.connected) return;
      const saved = sessionStorage.getItem(SESSION_KEY);
      if (!saved) { setConnected(true); return; }
      let data: unknown;
      try { data = JSON.parse(saved); } catch { clear(); setConnected(true); return; }
      s.timeout(8000).emit('room:rejoin', data, (err: Error | null, r?: Ack) => {
        if (!active || !s.connected) return;
        if (err) { s.disconnect(); s.connect(); return; }
        if (!err && r?.ok && r.snapshot) { update(r.snapshot); setSeat(r.seat!); setError(undefined); setConnected(true); }
        else if (r?.error?.includes('expired') || r?.error?.includes('not found')) { clear(); setError(r.error); setConnected(true); }
        else { setError('Reconnecting to your game…'); retry = setTimeout(resume, 2000); }
      });
    };
    s.on('connect', resume);
    s.on('disconnect', reason => { clearTimeout(retry); setConnected(false); busy.current = false; if (reason === 'io server disconnect' && active) retry = setTimeout(() => s.connect(), 2000); });
    s.on('room:snapshot', (snapshot: Snapshot) => { if (latest.current) update(snapshot); });
    s.on('session:expired', (message: string) => { clear(); setError(message); });
    return () => { active = false; clearTimeout(retry); s.disconnect(); };
  }, []);

  const request = (event: string, payload: object, onSuccess?: (r: Ack) => void) => {
    const s = sock.current;
    if (!connected || !s?.connected || busy.current) return;
    busy.current = true;
    s.timeout(8000).emit(event, payload, (err: Error | null, r?: Ack) => {
      busy.current = false;
      if (err || !r) {
        setError('No acknowledgement. Reconnecting to refresh authoritative state.');
        s.disconnect(); s.connect(); return;
      }
      if (!r.ok) { setError(r.error); return; }
      setError(undefined);
      if (r.snapshot) update(r.snapshot);
      onSuccess?.(r);
    });
  };
  const enter = (event: string, payload: object) => request(event, payload, r => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code: r.code, token: r.token }));
    setSeat(r.seat!);
  });
  return {
    connected, room, game, seat, error, clearError: () => setError(undefined),
    create: (name: string) => enter('room:create', { name }),
    join: (code: string, name: string) => enter('room:join', { code, name }),
    start: () => request('room:start', {}),
    dispatch: (a: Action) => { if (latest.current) request('game:action', { action: a, revision: latest.current.revision }); },
    leave: () => { if (sock.current?.connected) sock.current.emit('room:leave', {}, () => {}); clear(); },
  };
}
