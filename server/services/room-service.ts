import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { createGame, reduce } from '../../shared/engine';
import { aiAction } from '../../shared/ai';
import { COLORS, POWERS } from '../../shared/config';
import type { Action } from '../../shared/types';
import type { RoomRepository, Room, Seat } from '../repositories/room-repository';
import { toMatchRecord } from './match-service';

export const LEASE_MS = 30_000;
const HEARTBEAT_MS = 10_000;
const TTL = 86400;
export const online = (s: Seat, now = Date.now()) => !!s.connection && s.leaseUntil > now;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const clean = (v: unknown) => typeof v === 'string' ? v.replace(/[<>\x00-\x1f\x7f]/g, '').trim().slice(0, 16) || 'Player' : 'Player';
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('');
const expiry = () => Math.floor(Date.now() / 1000) + TTL;
const touch = (r: Room) => { r.updatedAt = Date.now(); r.expiresAt = expiry(); };
export class RoomError extends Error {}
export interface Binding { code: string; roomId: string; seat: string; connection: string }
export const toBinding = (r: Room, s: Seat, connection: string): Binding => ({ code: r.code, roomId: r.id, seat: s.id, connection });
export const owns = (r: Room, b: Binding) => r.id === b.roomId && r.seats.some(s => s.id === b.seat && s.connection === b.connection && online(s));

export function publicSnapshot(r: Room) {
  return { roomId: r.id, version: r.version, revision: r.revision,
    room: { code: r.code, started: !!r.game, seats: r.seats.map((s, i) => ({
      id: s.id, name: s.name, connected: online(s), host: i === 0 })) },
    game: r.game };
}

export function validAction(a: unknown): a is Action {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return false;
  const x = a as Record<string, unknown>;
  const idx = (v: unknown, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < max;
  return x.type === 'roll' || x.type === 'end' ||
    (x.type === 'move' && idx(x.token, 4)) || (x.type === 'pick' && idx(x.index, 2)) ||
    (x.type === 'power' && typeof x.power === 'string' && Object.hasOwn(POWERS, x.power) &&
      (x.target === undefined || (typeof x.target === 'string' && x.target.length <= 64)) &&
      (x.token === undefined || idx(x.token, 4)));
}

export class RoomService {
  constructor(private repo: RoomRepository) {}
  get(code: string) { return this.repo.get(code); }
  private seat(name: unknown, connection: string) {
    const token = randomBytes(32).toString('hex');
    const seat: Seat = { id: randomUUID(), name: clean(name), tokenHash: hash(token), connection, leaseUntil: Date.now() + LEASE_MS };
    return { seat, token };
  }
  async create(name: unknown, connection: string) {
    const { seat, token } = this.seat(name, connection);
    for (let i = 0; i < 10; i++) {
      const room: Room = { id: randomUUID(), code: newCode(), version: 0, revision: 0, seats: [seat],
        game: null, updatedAt: Date.now(), expiresAt: expiry() };
      if (await this.repo.create(room)) return { room, seat, token };
    }
    throw new RoomError('Could not allocate a room. Try again.');
  }
  private async mutate<T>(code: string, fn: (r: Room) => T, finish = false): Promise<{ room: Room; result: T }> {
    for (let i = 0; i < 6; i++) {
      const room = await this.repo.get(code);
      if (!room) throw new RoomError('Room not found or expired');
      const version = room.version;
      const oldPhase = room.game?.phase;
      const result = fn(room);
      room.version++; touch(room);
      const match = finish && oldPhase !== 'over' && room.game?.phase === 'over' ? toMatchRecord(room.code, room.game) : undefined;
      if (await this.repo.save(room, version, match)) return { room, result };
    }
    throw new RoomError('Room is busy. Please try again.');
  }
  async join(code: string, name: unknown, connection: string) {
    const { seat, token } = this.seat(name, connection);
    const { room } = await this.mutate(code, r => {
      if (r.game) throw new RoomError('Game already started');
      if (r.seats.length >= 4) throw new RoomError('Room is full');
      r.seats.push(seat);
    });
    return { room, seat, token };
  }
  async rejoin(code: string, token: string, connection: string) {
    const { room, result: seat } = await this.mutate(code, r => {
      const s = r.seats.find(x => x.tokenHash === hash(token));
      if (!s) throw new RoomError('Session expired');
      s.connection = connection; s.leaseUntil = Date.now() + LEASE_MS; return s;
    });
    return { room, seat };
  }
  async start(b: Binding) {
    return (await this.mutate(b.code, r => {
      if (!owns(r, b) || r.seats[0]?.id !== b.seat) throw new RoomError('Only the connected host can start');
      if (r.game) throw new RoomError('Game already started');
      if (r.seats.filter(s => online(s)).length < 2) throw new RoomError('Need at least 2 connected players');
      r.game = createGame(r.seats.map((s, i) => ({ id: s.id, name: s.name, color: COLORS[i], isAI: false })));
      r.revision++;
    })).room;
  }
  async action(b: Binding, action: Action, revision: number) {
    if (!validAction(action)) throw new RoomError('Invalid action');
    return (await this.mutate(b.code, r => {
      if (!owns(r, b)) throw new RoomError('Session expired or replaced');
      if (!r.game || r.revision !== revision) throw new RoomError('Game changed. Wait for the latest state.');
      if (r.game.players[r.game.turn].id !== b.seat) throw new RoomError("It's not your turn");
      const result = reduce(r.game, action);
      if (result.error) throw new RoomError(result.error);
      r.game = result.state; r.revision++;
    }, true)).room;
  }
  async leave(b: Binding, forget: boolean) {
    const r = await this.repo.get(b.code);
    if (!r || r.id !== b.roomId || !r.seats.some(s => s.id === b.seat && s.connection === b.connection)) return;
    return (await this.mutate(b.code, current => {
      const s = current.seats.find(s => s.id === b.seat && s.connection === b.connection);
      if (!s || current.id !== b.roomId) throw new RoomError('Session replaced');
      if (forget && !current.game) current.seats = current.seats.filter(x => x.id !== b.seat);
      else { s.connection = null; s.leaseUntil = 0; if (forget) s.tokenHash = ''; }
    })).room;
  }
  async tick(r: Room, bindings: Binding[]) {
    const now = Date.now();
    const own = r.seats.filter(s => bindings.some(b => b.roomId === r.id && b.seat === s.id && b.connection === s.connection));
    const renew = own.filter(s => s.leaseUntil < now + LEASE_MS - HEARTBEAT_MS);
    const mover = r.game && r.game.phase !== 'over' ? r.seats.find(s => s.id === r.game!.players[r.game!.turn].id) : undefined;
    // A connected peer drives takeover; if the last server dies, leases expire and can be reclaimed on rejoin.
    const takeover = mover && !online(mover, now) && own.length > 0 && !own.includes(mover);
    if (!renew.length && !takeover) return r;
    // A CAS conflict simply waits for the next poll. Never blindly replay a random action.
    const previous = r.version; const oldPhase = r.game?.phase;
    for (const s of renew) s.leaseUntil = now + LEASE_MS;
    if (takeover && r.game) {
      const res = reduce(r.game, aiAction(r.game));
      if (!res.error) { r.game = res.state; r.revision++; }
    }
    r.version++; touch(r);
    const match = oldPhase !== 'over' && r.game?.phase === 'over' ? toMatchRecord(r.code, r.game) : undefined;
    return await this.repo.save(r, previous, match) ? r : await this.repo.get(r.code);
  }
}
