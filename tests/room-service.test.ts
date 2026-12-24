import { describe, expect, it } from 'vitest';
import { MemoryRoomRepository } from '../server/repositories/room-repository';
import { RoomService, toBinding, publicSnapshot, validAction } from '../server/services/room-service';

async function setup() {
  const repo = new MemoryRoomRepository();
  const a = new RoomService(repo), b = new RoomService(repo);
  const host = await a.create('Host', 'server-a:host');
  const guest = await b.join(host.room.code, 'Guest', 'server-b:guest');
  const h = toBinding(host.room, host.seat, 'server-a:host');
  const g = toBinding(guest.room, guest.seat, 'server-b:guest');
  const started = await a.start(h);
  return { repo, a, b, host, guest, h, g, started };
}
describe('distributed room contract', () => {
  it('shares rooms across independent service instances and hides credentials', async () => {
    const { b, host, started } = await setup();
    const r = await b.get(host.room.code);
    expect(r?.game).toEqual(started.game);
    const publicData = JSON.stringify(publicSnapshot(r!));
    expect(publicData).not.toContain(host.token);
    expect(publicData).not.toContain('tokenHash');
    expect(publicData).not.toContain('server-a:host');
  });
  it('allows exactly one of two actions at the same revision', async () => {
    const { a, b, h, started } = await setup();
    const responses = await Promise.allSettled([
      a.action(h, { type: 'roll' }, started.revision),
      b.action(h, { type: 'roll' }, started.revision),
    ]);
    expect(responses.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const r = await b.get(h.code);
    expect(r!.revision).toBe(started.revision + 1);
    expect(r!.game!.rolls).toBe(1);
  });
  it('reconnects to a different server and revokes the stale socket', async () => {
    const { a, b, host, h, started } = await setup();
    const rolled = await a.action(h, { type: 'roll' }, started.revision);
    const next = await b.rejoin(h.code, host.token, 'replacement');
    expect(next.room.game).toEqual(rolled.game);
    await expect(a.action(h, { type: 'end' }, rolled.revision)).rejects.toThrow('Session expired or replaced');
    await a.leave(h, false); // stale disconnect must not evict replacement
    expect((await b.get(h.code))!.seats[0].connection).toBe('replacement');
  });
  it('rejects unauthorized operations and unknown/prototype powers', async () => {
    const { b, a, h, g, started } = await setup();
    await expect(b.action(g, { type: 'roll' }, started.revision)).rejects.toThrow("It's not your turn");
    await expect(a.rejoin(h.code, 'not-the-token', 'stranger')).rejects.toThrow('Session expired');
    expect(validAction({ type: 'power', power: 'constructor' })).toBe(false);
    expect(validAction({ type: 'move', token: -1 })).toBe(false);
    expect(validAction(null)).toBe(false);
  });
  it('has one AI takeover despite racing peers after a connection leaves', async () => {
    const { a, b, h, g } = await setup();
    await a.leave(h, false);
    const one = (await a.get(h.code))!, two = (await b.get(h.code))!;
    await Promise.all([a.tick(one, [g]), b.tick(two, [g])]);
    expect((await a.get(h.code))!.revision).toBe(one.revision);
    expect((await a.get(h.code))!.game!.seq).toBeGreaterThan(1);
  });
  it('keeps seat IDs stable after lobby host leaves', async () => {
    const repo = new MemoryRoomRepository(), a = new RoomService(repo);
    const h = await a.create('Host', 'h');
    const g = await a.join(h.room.code, 'Guest', 'g');
    await a.leave(toBinding(h.room, h.seat, 'h'), true);
    const r = await a.get(h.room.code);
    expect(r!.seats[0].id).toBe(g.seat.id);
    expect(publicSnapshot(r!).room.seats[0].host).toBe(true);
  });
});
