import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { randomBytes } from 'crypto';
import { Server, Socket } from 'socket.io';
import { createGame, reduce } from '../shared/engine';
import { aiAction } from '../shared/ai';
import { COLORS } from '../shared/config';
import type { Action, GameState } from '../shared/types';
import { config } from './config';
import { MatchService } from './services/match-service';
import { DynamoMatchRepository } from './repositories/dynamodb-match-repository';
import { FileMatchRepository } from './repositories/file-match-repository';

interface Seat { id: string; name: string; token: string; socketId: string | null }
interface Room { code: string; seats: Seat[]; game: GameState | null; timer?: NodeJS.Timeout; touched: number }
type Ack = (r: Record<string, unknown>) => void;

const PORT = config.port;
const app = express();
app.set('trust proxy', true); // behind the ALB
app.use(cors());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const rooms = new Map<string, Room>();

// ---- match history: DynamoDB when MATCH_TABLE is set, local JSON file otherwise
const matchService = new MatchService(
  config.matchTable
    ? new DynamoMatchRepository(config.matchTable, config.region)
    : new FileMatchRepository(config.dataDir, config.matchHistoryLimit),
);
app.get('/health', (_req, res) => res.status(200).json({ status: 'ok', rooms: rooms.size, uptime: Math.round(process.uptime()) }));
app.get('/api/matches', async (_req, res) => {
  try { res.json(await matchService.recent(20)); } catch (e) { console.error(e); res.status(500).json({ error: 'history unavailable' }); }
});

const dist = path.join(process.cwd(), 'dist');
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get('*', (_q, r) => r.sendFile(path.join(dist, 'index.html'))); }

// ---- helpers
const newCode = () => { let c = ''; do { c = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''); } while (rooms.has(c)); return c; };
const clean = (s: unknown) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, 16) || 'Player';
const publicRoom = (r: Room) => ({ code: r.code, started: !!r.game,
  seats: r.seats.map((s, i) => ({ id: s.id, name: s.name, connected: !!s.socketId, host: i === 0 })) });

function broadcast(r: Room) {
  r.touched = Date.now();
  io.to(r.code).emit('room:update', publicRoom(r));
  if (r.game) io.to(r.code).emit('game:state', r.game);
  schedule(r);
}

/** If the current player is offline, the computer plays for them so the game never stalls. */
function schedule(r: Room) {
  clearTimeout(r.timer);
  const g = r.game;
  if (!g || g.phase === 'over') return;
  const seat = r.seats.find((s) => s.id === g.players[g.turn].id);
  if (seat && !seat.socketId) r.timer = setTimeout(() => apply(r, aiAction(g)), 600);
}
function apply(r: Room, a: Action, socket?: Socket) {
  if (!r.game) return;
  const res = reduce(r.game, a);
  if (res.error) { socket?.emit('error:msg', res.error); return; }
  r.game = res.state;
  if (r.game.phase === 'over') void matchService.record(r.code, r.game);
  broadcast(r);
}
const validAction = (a: any): a is Action =>
  a && (a.type === 'roll' || a.type === 'end' || (a.type === 'move' && Number.isInteger(a.token)) || (a.type === 'pick' && Number.isInteger(a.index)) ||
    (a.type === 'power' && typeof a.power === 'string' && (a.target === undefined || typeof a.target === 'string') && (a.token === undefined || Number.isInteger(a.token))));

io.on('connection', (socket) => {
  const bind = (r: Room, s: Seat) => { s.socketId = socket.id; socket.data = { code: r.code, seat: s.id }; socket.join(r.code); };
  const mine = () => { const r = rooms.get(socket.data?.code); const s = r?.seats.find((x) => x.id === socket.data?.seat); return { r, s }; };

  socket.on('room:create', ({ name }: { name?: string }, ack: Ack) => {
    const r: Room = { code: newCode(), seats: [], game: null, touched: Date.now() };
    const s: Seat = { id: 'p0', name: clean(name), token: randomBytes(12).toString('hex'), socketId: null };
    r.seats.push(s); rooms.set(r.code, r); bind(r, s);
    ack?.({ ok: true, code: r.code, token: s.token, seat: s.id }); broadcast(r);
  });
  socket.on('room:join', ({ code, name }: { code?: string; name?: string }, ack: Ack) => {
    const r = rooms.get(String(code ?? '').toUpperCase().trim());
    if (!r) return ack?.({ ok: false, error: 'Room not found' });
    if (r.game) return ack?.({ ok: false, error: 'Game already started' });
    if (r.seats.length >= 4) return ack?.({ ok: false, error: 'Room is full' });
    const s: Seat = { id: 'p' + r.seats.length, name: clean(name), token: randomBytes(12).toString('hex'), socketId: null };
    r.seats.push(s); bind(r, s);
    ack?.({ ok: true, code: r.code, token: s.token, seat: s.id }); broadcast(r);
  });
  socket.on('room:rejoin', ({ code, token }: { code?: string; token?: string }, ack: Ack) => {
    const r = rooms.get(String(code ?? ''));
    const s = r?.seats.find((x) => x.token === token);
    if (!r || !s) return ack?.({ ok: false, error: 'Session expired' });
    bind(r, s); ack?.({ ok: true, code: r.code, seat: s.id }); broadcast(r);
  });
  socket.on('room:start', () => {
    const { r, s } = mine();
    if (!r || !s) return;
    if (s.id !== 'p0') return socket.emit('error:msg', 'Only the host can start');
    if (r.game) return;
    if (r.seats.length < 2) return socket.emit('error:msg', 'Need at least 2 players');
    r.game = createGame(r.seats.map((x, i) => ({ id: x.id, name: x.name, color: COLORS[i], isAI: false })));
    broadcast(r);
  });
  socket.on('game:action', (a: unknown) => {
    const { r, s } = mine();
    if (!r?.game || !s) return;
    if (!validAction(a)) return socket.emit('error:msg', 'Invalid action');
    if (r.game.players[r.game.turn].id !== s.id) return socket.emit('error:msg', "It's not your turn");
    apply(r, a, socket);
  });
  const leave = (forget: boolean) => {
    const { r, s } = mine();
    if (!r || !s) return;
    s.socketId = null; socket.leave(r.code); socket.data = {};
    if (forget && !r.game) {
      r.seats = r.seats.filter((x) => x !== s).map((x, i) => ({ ...x, id: 'p' + i }));
      // re-bind remaining sockets to renumbered seats
      for (const x of r.seats) if (x.socketId) { const sk = io.sockets.sockets.get(x.socketId); if (sk) sk.data = { code: r.code, seat: x.id }; io.to(x.socketId).emit('seat:update', x.id); }
      if (!r.seats.length) rooms.delete(r.code);
    }
    if (rooms.has(r.code)) broadcast(r);
  };
  socket.on('room:leave', () => leave(true));
  socket.on('disconnect', () => leave(false));
});

setInterval(() => { // drop abandoned rooms after 15 minutes with nobody connected
  for (const [c, r] of rooms) if (r.seats.every((s) => !s.socketId) && Date.now() - r.touched > 15 * 60_000) { clearTimeout(r.timer); rooms.delete(c); }
}, 60_000);

server.listen(PORT, () => console.log(`LudoVerse server on port ${PORT}`));

// Spot reclaim / rolling deploy: docker stop sends SIGTERM. Close sockets so clients reconnect to a healthy instance.
function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);
  io.close(() => process.exit(0));
  setTimeout(() => process.exit(0), config.shutdownGraceMs).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
