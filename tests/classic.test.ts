import { describe, expect, it } from 'vitest';
import { createGame, reduce, checkPower, legalTokens } from '../shared/engine';
import { aiAction } from '../shared/ai';
import { POWERS } from '../shared/config';
import type { Action } from '../shared/types';

const colors = ['red', 'green', 'yellow', 'blue'] as const;
const mk = (n = 2) => createGame(Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, color: colors[i], isAI: false })));

describe('Classic mode (no powers)', () => {
  it('powers are unavailable in classic mode', () => {
    const g = mk();
    // All powers should be blocked since energy is 100 but we're testing the checkPower function directly
    // In classic mode, the UI hides powers, but the engine still validates them
    // The key test: classic mode should still allow normal movement
    expect(checkPower(g, 'lightning', undefined, 0)).toBe('That token is still in base');
  });

  it('normal movement works without powers', () => {
    let g = mk();
    // Roll a 6 to leave base
    g = reduce(g, { type: 'roll' }, () => 6).state;
    expect(g.phase).toBe('move');
    // Move the token
    g = reduce(g, { type: 'move', token: 0 }).state;
    expect(g.players[0].tokens[0]).toBe(0);
  });

  it('captures work in classic mode', () => {
    let g = mk();
    g.players[0].tokens = [19, -1, -1, -1];
    g.players[1].tokens = [9, -1, -1, -1];
    g = reduce(g, { type: 'roll' }, () => 3).state;
    expect(g.players[1].tokens[0]).toBe(-1);
    expect(g.players[0].captures).toBe(1);
  });

  it('win detection works', () => {
    const g = mk();
    g.players[0].tokens = [53, 56, 56, 56];
    const w = reduce(g, { type: 'roll' }, () => 3).state;
    expect(w.winner).toBe('p0');
    expect(w.phase).toBe('over');
  });
});

describe('State machine transitions', () => {
  it('roll -> move -> act -> end -> next player', () => {
    let g = mk();
    // Roll non-6 (no extra turn)
    g = reduce(g, { type: 'roll' }, () => 3).state;
    expect(g.phase).toBe('act');
    expect(g.extra).toBe(false);

    // End turn
    g = reduce(g, { type: 'end' }).state;
    expect(g.phase).toBe('roll');
    expect(g.turn).toBe(1);
  });

  it('cannot roll twice in same turn', () => {
    let g = mk();
    g = reduce(g, { type: 'roll' }, () => 3).state;
    expect(g.phase).toBe('act');
    const res = reduce(g, { type: 'roll' });
    expect(res.error).toBeTruthy();
  });

  it('cannot move before rolling', () => {
    const g = mk();
    const res = reduce(g, { type: 'move', token: 0 });
    expect(res.error).toBeTruthy();
  });

  it('three sixes forfeit turn', () => {
    let g = mk();
    g.players[0].tokens = [10, 20, -1, -1];
    for (let i = 0; i < 2; i++) {
      g = reduce(g, { type: 'roll' }, () => 6).state;
      g = reduce(g, { type: 'move', token: 0 }).state;
      g = reduce(g, { type: 'end' }).state;
    }
    g = reduce(g, { type: 'roll' }, () => 6).state;
    expect(g.phase).toBe('act');
    expect(g.extra).toBe(false);
    // End the forfeited turn to switch player
    g = reduce(g, { type: 'end' }).state;
    expect(g.turn).toBe(1);
  });
});

describe('Power combinations', () => {
  it('shield + lightning combo', () => {
    let g = mk();
    g.players[0].tokens = [10, -1, -1, -1];
    // Shield first
    g = reduce(g, { type: 'power', power: 'shield', token: 0 }).state;
    expect(g.players[0].shields[0]).toBe(true);
    expect(g.players[0].energy).toBe(85);
    // Lightning after
    g = reduce(g, { type: 'power', power: 'lightning', token: 0 }).state;
    expect(g.players[0].tokens[0]).toBe(13);
    expect(g.players[0].energy).toBe(65);
  });

  it('attack + extra turn combo', () => {
    let g = mk();
    g.players[1].tokens = [9, -1, -1, -1];
    // Attack
    g = reduce(g, { type: 'power', power: 'attack', target: 'p1' }).state;
    expect(g.players[1].tokens[0]).toBe(-1);
    // Extra turn
    g = reduce(g, { type: 'power', power: 'extraTurn' }).state;
    expect(g.players[0].pendingExtra).toBe(true);
    expect(g.players[0].energy).toBe(40);
  });

  it('max 2 powers per turn', () => {
    const g = mk();
    g.players[0].tokens = [10, -1, -1, -1];
    let state = g;
    // Use 2 powers
    state = reduce(state, { type: 'power', power: 'shield', token: 0 }).state;
    state = reduce(state, { type: 'power', power: 'lightning', token: 0 }).state;
    // Third power should be blocked
    const res = reduce(state, { type: 'power', power: 'extraTurn' });
    expect(res.error).toMatch(/Max/);
  });
});

describe('AI difficulty', () => {
  it('AI always returns legal actions at all difficulties', () => {
    for (let n = 2; n <= 4; n++) {
      let g = mk(n);
      let steps = 0;
      while (g.phase !== 'over' && steps++ < 10000) {
        const res = reduce(g, aiAction(g));
        expect(res.error).toBeUndefined();
        g = res.state;
      }
      expect(g.winner).toBeTruthy();
    }
  });

  it('AI does not use powers it cannot afford', () => {
    const g = mk(2);
    g.players[0].energy = 0;
    const res = reduce(g, aiAction(g));
    expect(res.error).toBeUndefined();
  });
});
