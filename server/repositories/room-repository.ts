import type { GameState } from '../../shared/types';
import type { MatchRecord, MatchRepository } from './match-repository';

export interface Seat {
  id: string;
  name: string;
  tokenHash: string;
  connection: string | null;
  leaseUntil: number;
}
export interface Room {
  id: string;
  code: string;
  version: number;
  revision: number;
  seats: Seat[];
  game: GameState | null;
  expiresAt: number;
  updatedAt: number;
}
export interface RoomRepository {
  get(code: string): Promise<Room | undefined>;
  create(room: Room): Promise<boolean>;
  // The persisted version must be exactly previousVersion. A false result is a conflict.
  save(room: Room, previousVersion: number, finished?: MatchRecord): Promise<boolean>;
}
export class MemoryRoomRepository implements RoomRepository {
  private rooms = new Map<string, Room>();
  constructor(private matches?: MatchRepository) {}
  async get(code: string) {
    const room = this.rooms.get(code);
    if (!room || room.expiresAt <= Date.now() / 1000) { this.rooms.delete(code); return undefined; }
    return structuredClone(room);
  }
  async create(room: Room) {
    const existing = this.rooms.get(room.code);
    if (existing && existing.expiresAt > Date.now() / 1000) return false;
    if (this.rooms.size >= 1000) {
      for (const [code, r] of this.rooms) if (r.expiresAt <= Date.now() / 1000) this.rooms.delete(code);
      if (this.rooms.size >= 1000) throw new Error('Local room limit reached');
    }
    this.rooms.set(room.code, structuredClone(room)); return true;
  }
  async save(room: Room, version: number, finished?: MatchRecord) {
    const old = this.rooms.get(room.code);
    if (!old || old.id !== room.id || old.version !== version || old.expiresAt <= Date.now() / 1000) return false;
    this.rooms.set(room.code, structuredClone(room));
    if (finished && this.matches) await this.matches.save(finished).catch(e => console.error('Local history save failed', e));
    return true;
  }
}
