import { describe, it, expect } from 'vitest';
import { createGame } from '../shared/engine';
import { MatchService, toMatchRecord } from '../server/services/match-service';
import type { MatchRecord, MatchRepository } from '../server/repositories/match-repository';

class MemoryRepo implements MatchRepository {
  items: MatchRecord[] = [];
  async save(m: MatchRecord) { this.items.push(m); }
  async recent(n: number) { return this.items.slice(-n).reverse(); }
}
const setup = () => createGame([
  { id: 'p0', name: 'Asha', color: 'red', isAI: false },
  { id: 'p1', name: 'Ravi', color: 'blue', isAI: false },
]);

describe('match service', () => {
  it('maps a finished game to a record', () => {
    const g = setup();
    g.players[0].tokens = [56, 56, 56, 56];
    const rec = toMatchRecord('ABCDE', { ...g, winner: 'p0', phase: 'over' }, new Date('2026-01-01T00:00:00Z'));
    expect(rec.winner).toBe('Asha');
    expect(rec.players[0].home).toBe(4);
    expect(rec.at).toBe('2026-01-01T00:00:00.000Z');
  });

  it('stores and lists newest first', async () => {
    const repo = new MemoryRepo(); const svc = new MatchService(repo);
    await svc.record('AAAAA', setup()); await svc.record('BBBBB', setup());
    expect((await svc.recent(1))[0].code).toBe('BBBBB');
  });

  it('swallows repository failures', async () => {
    const svc = new MatchService({ save: async () => { throw new Error('boom'); }, recent: async () => [] });
    await expect(svc.record('CCCCC', setup())).resolves.toBeUndefined();
  });
});
