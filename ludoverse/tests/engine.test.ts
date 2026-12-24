import { describe, expect, it } from 'vitest';
import { CONFIG, FINISH } from '../shared/config';
import { TRACK, HOME } from '../shared/board';
import { aiAction } from '../shared/ai';
import { rollDie, secureInt } from '../shared/dice';
import { createGame, reduce, checkPower, legalTokens } from '../shared/engine';
import type { Action, GameState } from '../shared/types';

const colors = ['red', 'green', 'yellow', 'blue'] as const;
const mk = (n = 2): GameState => createGame(Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, color: colors[i], isAI: false })));
const run = (g: GameState, a: Action, d = 1) => reduce(g, a, () => d).state;

describe('secure dice', () => {
  it('is unbiased-looking and always 1..6', () => {
    const c = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 12000; i++) { const d = rollDie(); expect(d).toBeGreaterThanOrEqual(1); expect(d).toBeLessThanOrEqual(6); c[d]++; }
    for (let f = 1; f <= 6; f++) { expect(c[f]).toBeGreaterThan(1700); expect(c[f]).toBeLessThan(2300); }
    for (let i = 0; i < 1000; i++) expect(secureInt(5)).toBeLessThan(5);
  });
});
describe('board', () => {
  it('52 unique track squares, 4 home columns, contiguous path', () => {
    expect(new Set(TRACK.map((t) => t.join())).size).toBe(52);
    expect(Object.values(HOME).every((h) => h.length === 5)).toBe(true);
    TRACK.forEach((t, i) => { const n = TRACK[(i + 1) % 52]; expect(Math.max(Math.abs(t[0] - n[0]), Math.abs(t[1] - n[1]))).toBe(1); });
  });
});
describe('movement & capture', () => {
  it('needs a 6 to leave base; 6 gives an extra turn', () => {
    expect(run(mk(), { type: 'roll' }, 3).phase).toBe('act');
    let g = run(mk(), { type: 'roll' }, 6);
    expect(g.phase).toBe('move'); expect(g.extra).toBe(true);
    g = run(g, { type: 'move', token: 2 });
    expect(g.players[0].tokens).toEqual([-1, -1, 0, -1]);
  });
  it('auto-moves a single legal token', () => {
    const g = mk(); g.players[0].tokens = [10, -1, -1, -1];
    expect(run(g, { type: 'roll' }, 4).players[0].tokens[0]).toBe(14);
  });
  it('captures (energy + extra turn), safe squares protect, shields save one token', () => {
    let g = mk(); g.players[0].tokens = [19, -1, -1, -1]; g.players[1].tokens = [9, -1, -1, -1]; // both abs 22
    g = run(g, { type: 'roll' }, 3);
    expect(g.players[1].tokens[0]).toBe(-1); expect(g.players[0].captures).toBe(1); expect(g.extra).toBe(true); expect(g.players[0].energy).toBe(100);
    g = mk(); g.players[0].tokens = [5, -1, -1, -1]; g.players[1].tokens = [47, -1, -1, -1]; // abs 8 is safe
    expect(run(g, { type: 'roll' }, 3).players[1].tokens[0]).toBe(47);
    g = mk(); g.players[0].tokens = [19, -1, -1, -1]; g.players[1].tokens = [9, -1, -1, -1]; g.players[1].shields[0] = true;
    g = run(g, { type: 'roll' }, 3);
    expect(g.players[1].tokens[0]).toBe(9); expect(g.players[1].shields[0]).toBe(false);
  });
  it('exact roll to finish; win with all tokens home; home bonus', () => {
    const g = mk(); g.players[0].tokens = [53, FINISH, FINISH, FINISH]; g.players[0].energy = 50;
    expect(legalTokens(run(g, { type: 'roll' }, 4))).toEqual([]);
    const w = run(g, { type: 'roll' }, 3);
    expect(w.winner).toBe('p0'); expect(w.phase).toBe('over'); expect(w.players[0].energy).toBe(60);
  });
  it('three sixes forfeit the turn', () => {
    let g = mk(); g.players[0].tokens = [10, 20, -1, -1];
    for (let i = 0; i < 2; i++) { g = run(g, { type: 'roll' }, 6); g = run(g, { type: 'move', token: 0 }); g = run(g, { type: 'end' }); }
    g = run(g, { type: 'roll' }, 6);
    expect(g.phase).toBe('act'); expect(g.extra).toBe(false);
  });
  it('rejects duplicate rolls and out-of-phase actions', () => {
    const g = run(mk(), { type: 'roll' }, 3);
    expect(reduce(g, { type: 'roll' }).error).toBeTruthy();
    expect(reduce(mk(), { type: 'end' }).error).toBeTruthy();
    expect(reduce(mk(), { type: 'move', token: 0 }).error).toBeTruthy();
  });
});
describe('powers & energy', () => {
  it('lightning, shield, teleport respect rules and energy', () => {
    let g = mk(); g.players[0].tokens = [10, -1, 54, -1];
    g = run(g, { type: 'power', power: 'lightning', token: 0 });
    expect(g.players[0].tokens[0]).toBe(13); expect(g.players[0].energy).toBe(80);
    expect(checkPower(g, 'lightning', undefined, 2)).toMatch(/overshoot/);
    expect(checkPower(g, 'lightning', undefined, 1)).toMatch(/base/);
    g = run(g, { type: 'power', power: 'shield', token: 0 });
    expect(g.players[0].shields[0]).toBe(true);
    g = mk(); g.players[0].tokens = [10, -1, -1, -1];
    expect(run(g, { type: 'power', power: 'teleport', token: 0 }).players[0].tokens[0]).toBe(13);
    g.players[0].energy = 10; expect(checkPower(g, 'teleport', undefined, 0)).toMatch(/energy/i);
  });
  it('attack sends an exposed token to base; shield blocks it', () => {
    let g = mk(); g.players[1].tokens = [9, -1, -1, -1];
    expect(run(g, { type: 'power', power: 'attack', target: 'p1' }).players[1].tokens[0]).toBe(-1);
    g.players[1].shields[0] = true;
    g = run(g, { type: 'power', power: 'attack', target: 'p1' });
    expect(g.players[1].tokens[0]).toBe(9); expect(g.players[1].shields[0]).toBe(false);
    g = mk(); g.players[1].tokens = [0, -1, -1, -1]; // on a safe square
    expect(checkPower(g, 'attack', 'p1')).toMatch(/exposed/);
  });
  it('double dice: roll two, pick one', () => {
    const seq = [2, 6]; let g = reduce(mk(), { type: 'power', power: 'doubleDice' }, () => seq.shift()!).state;
    expect(g.phase).toBe('pick'); expect(g.choices).toEqual([2, 6]); expect(g.players[0].energy).toBe(70);
    g = run(g, { type: 'pick', index: 1 });
    expect(g.dice).toBe(6); expect(g.phase).toBe('move');
  });
  it('extra turn power, restore, energy cap', () => {
    let g = mk(); g.players[0].tokens = [10, -1, -1, -1];
    g = run(g, { type: 'power', power: 'extraTurn' }); g = run(g, { type: 'roll' }, 4);
    expect(g.extra).toBe(true);
    expect(run(g, { type: 'end' }).turn).toBe(0);
    g = mk(); expect(checkPower(g, 'restore')).toMatch(/full/);
    g.players[0].energy = 60; g = run(g, { type: 'power', power: 'restore' });
    expect(g.players[0].energy).toBe(90);
    expect(run(run(mk(), { type: 'roll' }, 3), { type: 'end' }).players[0].energy).toBe(CONFIG.maxEnergy);
  });
});
describe('AI', () => {
  it('AI-only games always finish with legal actions', () => {
    for (let n = 2; n <= 4; n++) {
      let g = mk(n), steps = 0;
      while (g.phase !== 'over' && steps++ < 60000) { const r = reduce(g, aiAction(g)); expect(r.error).toBeUndefined(); g = r.state; }
      expect(g.winner).toBeTruthy();
    }
  });
});
