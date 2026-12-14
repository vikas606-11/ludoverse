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
}

export function useLocalGame(setups: PlayerSetup[]): Controller {
  useState(() => { useLocalStore.getState().init(setups); });
  const state = useLocalStore((s) => s.state) ?? createGame(setups);
  const error = useLocalStore((s) => s.error);
  const dispatch = useLocalStore((s) => s.dispatch);
  return { state, seat: null, dispatch, error };
}

export interface RoomInfo { code: string; started: boolean; seats: { id: string; name: string; connected: boolean; host: boolean }[] }
type Ack = { ok: boolean; error?: string; code?: string; token?: string; seat?: string };
const KEY = 'ludoverse-session';
const URL = import.meta.env.DEV ? `http://${location.hostname}:3001` : undefined;

export function useOnlineGame() {
  const sock = useRef<Socket>();
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [seat, setSeat] = useState<string | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const s = io(URL as string, { transports: ['websocket', 'polling'] });
    sock.current = s;
    s.on('connect', () => {
      setConnected(true);
      const saved = localStorage.getItem(KEY);
      if (saved) s.emit('room:rejoin', JSON.parse(saved), (r: Ack) => {
        if (r.ok) setSeat(r.seat!); else localStorage.removeItem(KEY);
      });
    });
    s.on('disconnect', () => setConnected(false));
    s.on('room:update', setRoom);
    s.on('game:state', setGame);
    s.on('seat:update', setSeat);
    s.on('error:msg', (m: string) => setError(m));
    return () => { s.disconnect(); };
  }, []);

  const enter = (ev: string, payload: object) => new Promise<void>((resolve) => {
    sock.current?.emit(ev, payload, (r: Ack) => {
      if (r.ok) { localStorage.setItem(KEY, JSON.stringify({ code: r.code, token: r.token })); setSeat(r.seat!); setError(undefined); }
      else setError(r.error);
      resolve();
    });
  });
  return {
    connected, room, game, seat, error, clearError: () => setError(undefined),
    create: (name: string) => enter('room:create', { name }),
    join: (code: string, name: string) => enter('room:join', { code, name }),
    start: () => sock.current?.emit('room:start'),
    dispatch: (a: Action) => sock.current?.emit('game:action', a),
    leave: () => { sock.current?.emit('room:leave'); localStorage.removeItem(KEY); setRoom(null); setGame(null); setSeat(null); },
  };
}
