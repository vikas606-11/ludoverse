import { CONFIG, FINISH, TRACK_LAST } from './config';
import { absOf } from './board';
import { attackable, checkPower, cur, finishedCount, legalTokens, progress, reduce, validTokens } from './engine';
import type { Action, GameState, PowerId } from './types';

/** Weighted scoring (spec §7). */
const W = { capture: 30, home: 35, leaveBase: 22, progress: 25, safe: 20, leaveExposed: 15, risk: -20, jitter: 5 };

/** Is a token at `steps` of player `pi` within reach (1..6 squares) of an opponent token? */
function threatened(g: GameState, pi: number, steps: number): boolean {
  if (steps < 0 || steps > TRACK_LAST) return false;
  const abs = absOf(g.players[pi].color, steps);
  if (CONFIG.safe.includes(abs)) return false;
  return g.players.some((o, k) => k !== pi && o.tokens.some((t) => t >= 0 && t <= TRACK_LAST && absOf(o.color, t) !== abs && (abs - absOf(o.color, t) + 52) % 52 <= 6));
}

function scoreMove(before: GameState, after: GameState, pi: number, token: number): number {
  const a = after.players[pi], b = before.players[pi];
  const from = b.tokens[token], to = a.tokens[token];
  let v = (a.captures - b.captures) * W.capture + (finishedCount(a) - finishedCount(b)) * W.home;
  if (from === -1 && to >= 0) v += W.leaveBase;
  v += W.progress * Math.min(1, Math.max(0, to - Math.max(from, 0)) / 6);
  if (to >= 0 && to <= TRACK_LAST && CONFIG.safe.includes(absOf(a.color, to))) v += W.safe;
  if (threatened(before, pi, from) && !threatened(after, pi, to)) v += W.leaveExposed;
  if (threatened(after, pi, to)) v += W.risk;
  if (to > TRACK_LAST) v += 6; // home column is permanently safe
  return v + Math.random() * W.jitter;
}

/** Computer opponent: always returns a legal action. */
export function aiAction(g: GameState): Action {
  const p = cur(g), pi = g.turn;
  const pw = (power: PowerId, target?: string, token?: number): Action | null =>
    checkPower(g, power, target, token) === null ? { type: 'power', power, target, token } : null;

  if (g.phase === 'pick') {
    let best = 0, bv = -Infinity;
    [0, 1].forEach((idx) => {
      const sim = reduce(g, { type: 'pick', index: idx }).state;
      let v = g.choices![idx] === 6 ? 10 : 0;
      if (sim.phase === 'move') v += Math.max(...legalTokens(sim).map((t) => scoreMove(sim, reduce(sim, { type: 'move', token: t }).state, pi, t)));
      else if (sim.phase === 'act' && sim.players[pi].captures > p.captures) v += 30;
      else if (sim.phase === 'act' && legalTokens({ ...sim, dice: g.choices![idx] }).length === 0) v -= 20;
      if (v > bv) { bv = v; best = idx; }
    });
    return { type: 'pick', index: best };
  }
  if (g.phase === 'move') {
    let best = legalTokens(g)[0], bv = -Infinity;
    for (const t of legalTokens(g)) { const v = scoreMove(g, reduce(g, { type: 'move', token: t }).state, pi, t); if (v > bv) { bv = v; best = t; } }
    return { type: 'move', token: best };
  }
  if (g.phase === 'roll') {
    if (p.energy < 30) { const a = pw('restore'); if (a) return a; }
    if (p.tokens.every((s) => s === -1) && p.energy >= 60) { const a = pw('doubleDice'); if (a) return a; }
    const foes = g.players.filter((o) => o.id !== p.id && attackable(o) >= 0 && o.tokens[attackable(o)] >= 30).sort((a, b) => progress(b) - progress(a));
    if (foes[0] && p.energy >= 70 && Math.random() < 0.3) { const a = pw('attack', foes[0].id); if (a) return a; }
    if (p.energy >= 45) {
      const risky = validTokens(g, 'shield').filter((t) => threatened(g, pi, p.tokens[t])).sort((a, b) => p.tokens[b] - p.tokens[a]);
      if (risky[0] !== undefined) { const a = pw('shield', undefined, risky[0]); if (a) return a; }
    }
    if (p.energy >= 85) { const a = pw('extraTurn'); if (a) return a; }
    return { type: 'roll' };
  }
  // after the move: spend a boost only for a capture or bringing a token home
  if (p.energy >= 55) {
    for (const power of ['lightning', 'teleport'] as const)
      for (const t of validTokens(g, power)) {
        const n = reduce(g, { type: 'power', power, token: t }).state.players[pi];
        if (n.captures > p.captures || finishedCount(n) > finishedCount(p)) return { type: 'power', power, token: t };
      }
  }
  void FINISH;
  return { type: 'end' };
}
