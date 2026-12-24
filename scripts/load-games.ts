import { io, type Socket } from 'socket.io-client';
import { performance } from 'node:perf_hooks';
import { aiAction } from '../shared/ai';
import type { GameState } from '../shared/types';

const target = new URL(process.argv[2] ?? 'http://127.0.0.1:3001');
const count = Number(process.argv[3] ?? 5);
const steps = Number(process.argv[4] ?? 20);
if (!Number.isInteger(count) || count < 1 || count > 30 || !Number.isInteger(steps) || steps < 1 || steps > 100) throw new Error('Use 1–30 rooms, 1–100 actions per room.');
if (!['localhost', '127.0.0.1'].includes(target.hostname) && process.env.I_OWN_TARGET !== '1') throw new Error('Remote tests require I_OWN_TARGET=1 and authorization for your own demo deployment.');
if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Use an HTTP(S) app URL.');
type Result = { ok: boolean; error?: string; code?: string; seat?: string; snapshot?: { revision: number; game: GameState } };
const times: number[] = [];
let failed = 0, completed = 0;
async function connect() {
  const s = io(target.origin, { transports: ['websocket'], timeout: 5000, reconnection: false });
  await new Promise<void>((resolve, reject) => {
    s.once('connect', resolve); s.once('connect_error', e => { s.disconnect(); reject(e); });
  });
  return s;
}
async function ask(s: Socket, event: string, payload: object, measure = false): Promise<Result> {
  const start = performance.now();
  return new Promise((resolve, reject) => s.timeout(8000).emit(event, payload, (err: Error | null, r: Result) => {
    if (err || !r?.ok) reject(err ?? new Error(r?.error || 'rejected')); else {
      if (measure) times.push(performance.now() - start);
      resolve(r);
    }
  }));
}
async function room(index: number) {
  const sockets: Socket[] = [];
  try {
    const a = await connect(); sockets.push(a); const b = await connect(); sockets.push(b);
    const host = await ask(a, 'room:create', { name: 'LoadHost' + index });
    const guest = await ask(b, 'room:join', { name: 'LoadGuest' + index, code: host.code });
    let snap = (await ask(a, 'room:start', {})).snapshot!;
    for (let step = 0; step < steps && snap.game.phase !== 'over'; step++) {
      const player = snap.game.players[snap.game.turn].id;
      const s = player === guest.seat ? b : a;
      snap = (await ask(s, 'game:action', { action: aiAction(snap.game), revision: snap.revision }, true)).snapshot!;
      await new Promise(r => setTimeout(r, 220)); // bounded paced traffic, not a flood
    }
    completed++;
  } catch (e) { failed++; console.error('Room workload failed', index, (e as Error).message); }
  finally { for (const s of sockets) s.disconnect(); }
}
const start = performance.now();
for (let i = 0; i < count; i += 5) await Promise.all(Array.from({ length: Math.min(5, count - i) }, (_, n) => room(i + n)));
times.sort((a, b) => a - b);
const percentile = (p: number) => times.length ? +times[Math.ceil(times.length * p) - 1].toFixed(1) : null;
console.log(JSON.stringify({ requestedRooms: count, completedWorkloads: completed, failedWorkloads: failed,
  acceptedActions: times.length, elapsedSeconds: +((performance.now() - start) / 1000).toFixed(2),
  actionAckP50ms: percentile(.5), actionAckP95ms: percentile(.95) }, null, 2));
if (failed) process.exitCode = 1;
