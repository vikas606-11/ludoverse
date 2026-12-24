import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { Server, Socket } from 'socket.io';
import { config } from './config';
import { MatchService } from './services/match-service';
import { DynamoMatchRepository } from './repositories/dynamodb-match-repository';
import { FileMatchRepository } from './repositories/file-match-repository';
import { DynamoRoomRepository } from './repositories/dynamodb-room-repository';
import { MemoryRoomRepository, type Room } from './repositories/room-repository';
import { RoomService, RoomError, publicSnapshot, toBinding, validAction, type Binding } from './services/room-service';

type Ack = (r: Record<string, unknown>) => void;
const app = express();
app.disable('x-powered-by');
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 8192, transports: ['websocket'],
  allowRequest: (req, cb) => {
    // Browser clients are same-origin (Vite proxies in development). Native clients may omit Origin.
    const origin = req.headers.origin;
    let allowed = !origin;
    if (origin) {
      try { allowed = config.allowedOrigin ? origin === config.allowedOrigin : new URL(origin).host === req.headers.host; }
      catch { allowed = false; }
    }
    cb(null, allowed);
  },
});
if (!!config.roomTable !== !!config.matchTable) throw new Error('ROOM_TABLE and MATCH_TABLE must be configured together');
const matches = config.matchTable
  ? new DynamoMatchRepository(config.matchTable, config.region, undefined, config.dynamoEndpoint)
  : new FileMatchRepository(config.dataDir, config.matchHistoryLimit);
const persistent = config.roomTable ? new DynamoRoomRepository(config.roomTable, config.matchTable, config.region, config.dynamoEndpoint) : undefined;
const rooms = new RoomService(persistent ?? new MemoryRoomRepository(matches));
const matchService = new MatchService(matches);
const bindings = new Map<string, Binding>();
const lastSent = new Map<string, { version: number; signature: string }>();
let draining = false;
let syncing = false;
let actions = 0, rejected = 0, syncErrors = 0, inFlight = 0;
let dependencyReady = !persistent;
let cachedHistory: { until: number; data: Awaited<ReturnType<MatchService["recent"]>> } | undefined;
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});
app.get('/health', (_req, res) => res.status(draining ? 503 : 200).json({
  status: draining ? 'draining' : 'ok', storage: persistent ? 'dynamodb' : 'memory',
  uptime: Math.round(process.uptime()), connections: io.engine.clientsCount }));
app.get('/ready', (_req, res) => res.status(dependencyReady && !draining ? 200 : 503).json({ ready: dependencyReady && !draining }));
app.get('/api/matches', async (_req, res) => {
  try {
    if (!cachedHistory || cachedHistory.until < Date.now()) cachedHistory = { until: Date.now() + 2000, data: await matchService.recent(20) };
    res.set('Cache-Control', 'no-store').json(cachedHistory.data);
  }
  catch (e) { console.error('History unavailable', e); res.status(503).json({ error: 'history unavailable' }); }
});
const dist = path.join(process.cwd(), 'dist');
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get('*', (_q, r) => r.sendFile(path.join(dist, 'index.html'))); }

function emitSnapshot(socket: Socket, r: Room) {
  const b = bindings.get(socket.id);
  const sent = lastSent.get(socket.id);
  if (sent && r.version < sent.version && b?.roomId === r.id) return;
  if (!b || b.roomId !== r.id || !r.seats.some(s => s.id === b.seat && s.connection === b.connection)) {
    bindings.delete(socket.id); lastSent.delete(socket.id);
    socket.emit('session:expired', 'Session replaced, removed or expired'); return;
  }
  const snapshot = publicSnapshot(r);
  const signature = JSON.stringify([r.version, snapshot.room.seats.map(s => s.connected)]);
  if (sent?.signature === signature) return;
  lastSent.set(socket.id, { version: r.version, signature });
  socket.emit('room:snapshot', snapshot);
}
function publish(r: Room) {
  for (const [id, b] of bindings) if (b.code === r.code) {
    const s = io.sockets.sockets.get(id); if (s) emitSnapshot(s, r);
  }
}
const codeOf = (v: unknown) => {
  if (typeof v !== 'string' || !/^[A-HJ-NP-Z2-9]{5}$/.test(v.toUpperCase().trim())) throw new RoomError('Invalid room code');
  return v.toUpperCase().trim();
};
const obj = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new RoomError('Invalid request');
  return v as Record<string, unknown>;
};
function respond(ack: unknown, data: Record<string, unknown>) { if (typeof ack === 'function') (ack as Ack)(data); }

io.on('connection', socket => {
  if (draining || io.engine.clientsCount > 1000) { socket.disconnect(true); return; }
  let busy = false, tokens = 20, refill = Date.now();
  // Bounded per-connection rate. Edge IP throttling is still recommended for a public launch.
  const run = async (ack: unknown, fn: () => Promise<Record<string, unknown>>) => {
    const now = Date.now(); tokens = Math.min(20, tokens + (now - refill) / 200); refill = now;
    if (tokens < 1 || busy || draining) { respond(ack, { ok: false, error: 'Server busy; retry shortly' }); return; }
    tokens--; busy = true; inFlight++;
    try { respond(ack, { ok: true, ...await fn() }); }
    catch (e) {
      rejected++;
      if (!(e instanceof RoomError)) console.error('Room operation failed', e);
      respond(ack, { ok: false, error: e instanceof RoomError ? e.message : 'Service temporarily unavailable' });
    } finally { busy = false; inFlight--; }
  };
  const mine = () => { const b = bindings.get(socket.id); if (!b) throw new RoomError('Join a room first'); return b; };
  const unbound = () => { if (bindings.has(socket.id)) throw new RoomError('Leave your current room first'); };
  const enter = async (result: Awaited<ReturnType<RoomService['create']>> | Awaited<ReturnType<RoomService['rejoin']>>) => {
    const b = toBinding(result.room, result.seat, socket.id);
    if (!socket.connected) { await rooms.leave(b, false); throw new RoomError('Connection lost'); }
    bindings.set(socket.id, b); lastSent.delete(socket.id);
    publish(result.room);
    return { code: result.room.code, seat: result.seat.id, roomId: result.room.id,
      ...('token' in result ? { token: result.token } : {}), snapshot: publicSnapshot(result.room) };
  };
  socket.on('room:create', (p, ack) => void run(ack, async () => { unbound(); return enter(await rooms.create(obj(p).name, socket.id)); }));
  socket.on('room:join', (p, ack) => void run(ack, async () => { unbound(); const x = obj(p); return enter(await rooms.join(codeOf(x.code), x.name, socket.id)); }));
  socket.on('room:rejoin', (p, ack) => void run(ack, async () => {
    unbound(); const x = obj(p);
    if (typeof x.token !== 'string' || !/^[a-f0-9]{64}$/.test(x.token)) throw new RoomError('Session expired');
    return enter(await rooms.rejoin(codeOf(x.code), x.token, socket.id));
  }));
  socket.on('room:start', (_p, ack) => void run(ack, async () => { const r = await rooms.start(mine()); publish(r); return { snapshot: publicSnapshot(r) }; }));
  socket.on('game:action', (p, ack) => void run(ack, async () => {
    const x = obj(p); if (!validAction(x.action) || typeof x.revision !== 'number' || !Number.isSafeInteger(x.revision)) throw new RoomError('Invalid action');
    const r = await rooms.action(mine(), x.action, x.revision); if (r.game?.phase === 'over') cachedHistory = undefined; actions++; publish(r); return { snapshot: publicSnapshot(r) };
  }));
  const leave = async (forget: boolean) => {
    const b = bindings.get(socket.id); bindings.delete(socket.id); lastSent.delete(socket.id);
    if (b) { const r = await rooms.leave(b, forget); if (r) publish(r); }
  };
  socket.on('room:leave', (_p, ack) => void run(ack, async () => { await leave(true); return {}; }));
  socket.on('disconnect', () => { void leave(false).catch(e => console.error('Disconnect cleanup failed', e)); });
});

async function poll() {
  if (syncing || draining) return;
  syncing = true;
  try {
    const groups = new Map<string, Binding[]>();
    for (const b of bindings.values()) groups.set(b.code, [...(groups.get(b.code) ?? []), b]);
    // Bound concurrent database calls; no scans, no polling rooms without a connected peer.
    const jobs = [...groups.entries()];
    for (let i = 0; i < jobs.length; i += 20) await Promise.all(jobs.slice(i, i + 20).map(async ([code, bs]) => {
      try {
        const r = await rooms.get(code);
        const updated = r && await rooms.tick(r, bs);
        if (updated) publish(updated);
        else for (const [id, b] of bindings) if (b.code === code) {
          bindings.delete(id); lastSent.delete(id); io.sockets.sockets.get(id)?.emit('session:expired', 'Room expired');
        }
      } catch (e) { syncErrors++; console.error('Room sync failed', e); }
    }));
  } finally { syncing = false; }
}
const timer = setInterval(() => void poll(), config.roomPollMs);
timer.unref();
const telemetry = setInterval(() => console.log(JSON.stringify({ event: 'metrics', connections: io.engine.clientsCount,
  localRooms: new Set([...bindings.values()].map(b => b.code)).size, acceptedActions: actions, rejectedActions: rejected, syncErrors, dependencyReady, rssBytes: process.memoryUsage().rss })), 60_000);
telemetry.unref();
const probe = setInterval(() => { if (persistent) void persistent.ready().then(() => { dependencyReady = true; }).catch(() => { dependencyReady = false; }); }, 30_000);
probe.unref();
async function boot() {
  if (persistent) { await persistent.ready(); dependencyReady = true; }
  server.listen(config.port, config.host, () => console.log('LudoVerse listening on ' + config.port));
}
void boot().catch(e => { console.error('Startup failed', e); process.exit(1); });
function shutdown(signal: string) {
  if (draining) return;
  draining = true; clearInterval(timer); clearInterval(probe); clearInterval(telemetry); console.log(signal + ': draining');
  // Stop accepting operations; give current writes a short window before disconnecting.
  const check = setInterval(() => { if (!inFlight && !syncing) { clearInterval(check); io.close(() => process.exit(0)); } }, 100);
  check.unref();
  setTimeout(() => process.exit(0), config.shutdownGraceMs).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
