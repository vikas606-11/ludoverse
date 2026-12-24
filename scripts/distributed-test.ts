import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { io, type Socket } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import { initLocalDb } from './init-local-db';
import { DynamoRoomRepository } from '../server/repositories/dynamodb-room-repository';
import { DeleteTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import type { GameState } from '../shared/types';

const endpoint = process.env.DYNAMODB_ENDPOINT ?? 'http://127.0.0.1:8000';
const suffix = randomUUID().slice(0, 8);
const ROOM_TABLE = 'test-rooms-' + suffix, MATCH_TABLE = 'test-matches-' + suffix;
const env = { ...process.env, ROOM_TABLE, MATCH_TABLE, DYNAMODB_ENDPOINT: endpoint,
  AWS_REGION: 'ap-south-1', AWS_ACCESS_KEY_ID: 'local', AWS_SECRET_ACCESS_KEY: 'local', ROOM_POLL_MS: '500' };
const processes: ChildProcess[] = [], sockets: Socket[] = [];
const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
interface Snap { roomId: string; version: number; revision: number; room: { code: string; seats: { id: string }[] }; game: GameState | null }
interface Result { ok: boolean; error?: string; code?: string; token?: string; seat?: string; snapshot?: Snap }
const latest = new Map<Socket, Snap>();
async function waitFor(fn: () => boolean | Promise<boolean>, label: string) {
  for (let i = 0; i < 100; i++) { if (await fn()) return; await delay(150); }
  throw new Error('Timeout: ' + label);
}
async function launch(port: number) {
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...env, PORT: String(port) }, stdio: 'inherit' });
  processes.push(child);
  await waitFor(async () => { try { return (await fetch('http://127.0.0.1:' + port + '/health')).ok; } catch { return false; } }, 'server ' + port);
  return child;
}
async function connect(port: number) {
  const s = io('http://127.0.0.1:' + port, { transports: ['websocket'], reconnection: false, timeout: 3000 });
  sockets.push(s); s.on('room:snapshot', x => latest.set(s, x));
  await waitFor(() => s.connected, 'socket ' + port); return s;
}
function ask(s: Socket, event: string, payload: object): Promise<Result> {
  return new Promise((resolve, reject) => s.timeout(5000).emit(event, payload, (err: Error | null, result: Result) => {
    if (err) reject(err); else { if (result.snapshot) latest.set(s, result.snapshot); resolve(result); }
  }));
}
async function main() {
  await initLocalDb(endpoint, ROOM_TABLE, MATCH_TABLE);
  const proc1 = await launch(3311); await launch(3312);
  const a = await connect(3311), b = await connect(3312);
  const created = await ask(a, 'room:create', { name: 'Host' }); assert.equal(created.ok, true);
  const joined = await ask(b, 'room:join', { name: 'Guest', code: created.code }); assert.equal(joined.ok, true);
  await waitFor(() => latest.get(a)?.room.seats.length === 2, 'cross-server lobby');
  const started = await ask(a, 'room:start', {}); assert.equal(started.ok, true);
  await waitFor(() => !!latest.get(b)?.game, 'cross-server game start');
  const revision = started.snapshot!.revision;
  const unauthorized = await ask(b, 'game:action', { action: { type: 'roll' }, revision }); assert.equal(unauthorized.ok, false);
  const rolled = await ask(a, 'game:action', { action: { type: 'roll' }, revision }); assert.equal(rolled.ok, true);
  const duplicate = await ask(a, 'game:action', { action: { type: 'roll' }, revision }); assert.equal(duplicate.ok, false);
  await waitFor(() => latest.get(b)?.revision === rolled.snapshot!.revision, 'cross-server roll propagation');
  console.log('PASS cross-server room creation, start, action, authorization and stale-action rejection');
  proc1.kill('SIGKILL'); await once(proc1, 'exit');
  const replacement = await connect(3312);
  const restored = await ask(replacement, 'room:rejoin', { code: created.code, token: created.token });
  assert.equal(restored.ok, true); assert.deepEqual(restored.snapshot!.game, rolled.snapshot!.game);
  assert.equal(restored.snapshot!.revision, rolled.snapshot!.revision);
  console.log('PASS abrupt server loss: reconnect on surviving server with exact committed state');
  // Seed a legal near-finish state in the isolated test tables, then use a genuine action to win.
  process.env.AWS_ACCESS_KEY_ID = 'local'; process.env.AWS_SECRET_ACCESS_KEY = 'local';
  const store = new DynamoRoomRepository(ROOM_TABLE, MATCH_TABLE, 'ap-south-1', endpoint);
  const room = (await store.get(created.code!))!;
  const prev = room.version; room.version++; room.revision++;
  room.game!.turn = 0; room.game!.phase = 'move'; room.game!.dice = 3; room.game!.players[0].tokens = [53, 56, 56, 56];
  assert.equal(await store.save(room, prev), true);
  await waitFor(() => latest.get(replacement)?.revision === room.revision, 'near-win snapshot');
  const won = await ask(replacement, 'game:action', { action: { type: 'move', token: 0 }, revision: room.revision });
  assert.equal(won.ok, true, won.error); assert.equal(won.snapshot!.game!.phase, 'over');
  const matches = await (await fetch('http://127.0.0.1:3312/api/matches')).json() as { winner?: string }[];
  assert.equal(matches.length, 1); assert.equal(matches[0].winner, 'Host');
  console.log('PASS winning room state and match history committed together');
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => {
  sockets.forEach(s => s.disconnect());
  for (const p of processes) if (p.exitCode === null && p.signalCode === null) p.kill('SIGKILL');
  const client = new DynamoDBClient({ endpoint, region: 'ap-south-1', credentials: { accessKeyId: 'local', secretAccessKey: 'local' } });
  // Only the randomly named test tables are removed.
  if (['localhost', '127.0.0.1', 'ddb'].includes(new URL(endpoint).hostname)) {
    for (const TableName of [ROOM_TABLE, MATCH_TABLE]) await client.send(new DeleteTableCommand({ TableName })).catch(() => {});
  }
  client.destroy();
});
