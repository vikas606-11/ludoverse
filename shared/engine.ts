import { CONFIG, FINISH, POWERS, TRACK_LAST } from './config';
import { absOf, tileAt } from './board';
import { rollDie, type Dice } from './dice';
import type { Action, GameState, LogKind, Player, PlayerSetup, PowerId } from './types';

export const cur = (g: GameState) => g.players[g.turn];
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const onTrack = (s: number) => s >= 0 && s <= TRACK_LAST;

export const finishedCount = (p: Player) => p.tokens.filter((s) => s === FINISH).length;
export const progress = (p: Player) => p.tokens.reduce((a, s) => a + Math.max(s, 0), 0);
export const score = (p: Player) => progress(p) + finishedCount(p) * 50 + p.captures * 30;

export function createGame(setups: PlayerSetup[]): GameState {
  const n = CONFIG.tokensPerPlayer;
  const players: Player[] = setups.map((s) => ({
    ...s, tokens: Array(n).fill(-1), shields: Array(n).fill(false), energy: CONFIG.startEnergy,
    restoreUses: POWERS.restore.uses ?? 0, powersUsed: 0, captures: 0, streak: 0, pendingExtra: false,
  }));
  const g: GameState = { players, turn: 0, turnCount: 1, phase: 'roll', dice: null, choices: null, rolls: 0, extra: false, sixes: 0, winner: null, seq: 0, log: [] };
  say(g, 'turn', `${players[0].name} starts the game!`, players[0].id);
  return g;
}

function say(g: GameState, kind: LogKind, text: string, playerId: string | null = null, power?: PowerId) {
  g.log.push({ id: ++g.seq, turn: g.turnCount, playerId, kind, text, power });
  if (g.log.length > 300) g.log.shift();
}
const gain = (p: Player, n: number) => { p.energy = clamp(p.energy + n, 0, CONFIG.maxEnergy); };

export function legalTokens(g: GameState): number[] {
  const p = cur(g), d = g.dice;
  if (!d) return [];
  return p.tokens.map((_, i) => i).filter((i) => {
    const s = p.tokens[i];
    return s === -1 ? d === CONFIG.enterRoll : s < FINISH && s + d <= FINISH;
  });
}

/** Capture unprotected opponent tokens on this square (safe squares and shielded tokens survive). */
function capture(g: GameState, p: Player, abs: number): number {
  if (CONFIG.safe.includes(abs)) return 0;
  let n = 0;
  for (const o of g.players) {
    if (o === p) continue;
    const idx = o.tokens.map((s, j) => (onTrack(s) && absOf(o.color, s) === abs ? j : -1)).filter((j) => j >= 0);
    const hit: number[] = [];
    for (const j of idx) {
      if (o.shields[j]) { o.shields[j] = false; say(g, 'power', `${o.name}'s Shield saved a token from ${p.name}!`, o.id, 'shield'); }
      else hit.push(j);
    }
    hit.forEach((j) => { o.tokens[j] = -1; o.shields[j] = false; });
    if (hit.length) { n += hit.length; say(g, 'capture', `${p.name} captured ${hit.length > 1 ? hit.length + ' tokens of ' : 'a token of '}${o.name}!`, p.id); }
  }
  return n;
}

function place(g: GameState, p: Player, i: number, to: number) {
  p.tokens[i] = to;
  let captured = 0;
  const finished = to === FINISH;
  if (onTrack(to)) {
    const abs = absOf(p.color, to);
    captured = capture(g, p, abs);
    switch (tileAt(abs)) {
      case 'energy': gain(p, CONFIG.gain.energyTile); say(g, 'tile', `${p.name} found an energy tile (+${CONFIG.gain.energyTile})`, p.id); break;
      case 'power':
        if (!p.shields[i]) { p.shields[i] = true; say(g, 'tile', `${p.name} found a power tile: free Shield on token ${i + 1}!`, p.id, 'shield'); }
        else { gain(p, CONFIG.powerTileFallbackEnergy); say(g, 'tile', `${p.name} found a power tile (+${CONFIG.powerTileFallbackEnergy} energy)`, p.id); }
    }
  }
  return { captured, finished };
}

/** Rewards, streaks, achievements, extra turns and win detection after a token has moved. */
function resolve(g: GameState, p: Player, i: number, r: { captured: number; finished: boolean }) {
  if (r.finished) {
    gain(p, CONFIG.gain.home); say(g, 'move', `${p.name}'s token ${i + 1} reached home! 🏠 (+${CONFIG.gain.home} energy)`, p.id);
    if (finishedCount(p) === 1) say(g, 'achievement', `🏅 ${p.name}: Homecoming — first token home!`, p.id);
    if (CONFIG.finishGivesExtraTurn) g.extra = true;
  }
  if (r.captured) {
    p.captures += r.captured; p.streak++;
    gain(p, CONFIG.gain.capture * r.captured);
    if (g.players.reduce((a, x) => a + x.captures, 0) === r.captured) say(g, 'achievement', `🏅 ${p.name}: First Blood!`, p.id);
    if (p.streak >= 2) { gain(p, CONFIG.gain.streak * (p.streak - 1)); say(g, 'achievement', `🔥 ${p.name}: capture streak ×${p.streak}! (+${CONFIG.gain.streak * (p.streak - 1)} energy)`, p.id); }
    if (CONFIG.captureGivesExtraTurn) g.extra = true;
  } else p.streak = 0;
  if (p.tokens.every((s) => s === FINISH)) { g.winner = p.id; g.phase = 'over'; say(g, 'win', `${p.name} brought every token home and wins!`, p.id); }
}

function doMove(g: GameState, p: Player, i: number, d: number) {
  const from = p.tokens[i];
  say(g, 'move', from === -1 ? `${p.name} brings token ${i + 1} out of base` : `${p.name} moves token ${i + 1} by ${d}`, p.id);
  g.phase = 'act';
  resolve(g, p, i, place(g, p, i, from === -1 ? 0 : from + d));
  if (p.pendingExtra && !g.winner) { p.pendingExtra = false; g.extra = true; say(g, 'power', `${p.name}'s Extra Turn activates!`, p.id, 'extraTurn'); }
}

/** Shared by Roll and Double Dice pick. */
function afterDice(g: GameState, p: Player, d: number) {
  g.dice = d; g.choices = null; g.extra = false;
  g.sixes = d === 6 ? g.sixes + 1 : 0;
  if (g.sixes >= CONFIG.maxConsecutiveSixes) {
    g.sixes = 0; g.phase = 'act';
    say(g, 'roll', `${p.name} rolled a third 6 in a row: turn forfeited!`, p.id);
    return;
  }
  g.extra = CONFIG.sixGivesExtraTurn && d === 6;
  const moves = legalTokens(g);
  say(g, 'roll', `${p.name} rolled a ${d}${moves.length ? '' : ' — no legal move'}`, p.id);
  if (!moves.length) g.phase = 'act';
  else if (moves.length === 1 && CONFIG.autoMoveSingle) doMove(g, p, moves[0], d);
  else g.phase = 'move';
}

export function nextSafeStep(p: Player, s: number): number {
  for (let t = s + 1; t <= TRACK_LAST; t++) if (CONFIG.safe.includes(absOf(p.color, t))) return t;
  return -1;
}
/** opponent's most advanced token that is on the shared track and not on a safe square */
export function attackable(o: Player): number {
  let best = -1;
  o.tokens.forEach((s, j) => { if (onTrack(s) && !CONFIG.safe.includes(absOf(o.color, s)) && (best < 0 || s > o.tokens[best])) best = j; });
  return best;
}

export function checkPower(g: GameState, power: PowerId, target?: string, token?: number): string | null {
  if (g.phase === 'over') return 'The game is over';
  if (!Object.hasOwn(POWERS, power)) return 'Unknown power';
  const p = cur(g), def = POWERS[power];
  if (p.powersUsed >= CONFIG.maxPowersPerTurn) return `Max ${CONFIG.maxPowersPerTurn} powers per turn`;
  if (p.energy < def.cost) return `Not enough energy (need ${def.cost})`;
  const s = token === undefined ? undefined : p.tokens[token];
  switch (power) {
    case 'shield':
      if (s === undefined) return 'Choose a token';
      if (!onTrack(s)) return 'Only tokens on the main track can be shielded';
      if (p.shields[token!]) return 'Token already shielded'; break;
    case 'lightning':
      if (s === undefined) return 'Choose a token';
      if (s < 0) return 'That token is still in base';
      if (s + def.amount! > FINISH) return 'Would overshoot home'; break;
    case 'teleport':
      if (s === undefined) return 'Choose a token';
      if (!onTrack(s)) return 'Only tokens on the main track can teleport';
      if (nextSafeStep(p, s) < 0) return 'No safe square ahead'; break;
    case 'attack': {
      const t = g.players.find((x) => x.id === target);
      if (!t || t.id === p.id) return 'Choose an opponent';
      if (attackable(t) < 0) return 'No exposed token to attack'; break;
    }
    case 'doubleDice': if (g.phase !== 'roll') return 'Only before rolling'; break;
    case 'extraTurn': if (p.pendingExtra) return 'Extra Turn already queued'; break;
    case 'restore':
      if (p.restoreUses <= 0) return 'No restores left';
      if (p.energy >= CONFIG.maxEnergy) return 'Energy is already full'; break;
  }
  return null;
}
export const validTokens = (g: GameState, power: PowerId) =>
  cur(g).tokens.map((_, i) => i).filter((i) => checkPower(g, power, undefined, i) === null);

export function check(g: GameState, a: Action): string | null {
  if (g.phase === 'over') return 'The game is over';
  switch (a.type) {
    case 'roll': return g.phase === 'roll' ? null : 'You already rolled this turn';
    case 'pick': return g.phase === 'pick' && (a.index === 0 || a.index === 1) ? null : 'Nothing to pick';
    case 'move': return g.phase === 'move' && legalTokens(g).includes(a.token) ? null : 'That token cannot move';
    case 'end': return g.phase === 'act' ? null : 'Finish your move first';
    default: return checkPower(g, a.power, a.target, a.token);
  }
}

/** Pure reducer. `dice` is the only source of randomness (defaults to the crypto-secure die). */
export function reduce(state: GameState, a: Action, dice: Dice = rollDie): { state: GameState; error?: string } {
  const error = check(state, a);
  if (error) return { state, error };
  const g: GameState = structuredClone(state);
  const p = cur(g);

  if (a.type === 'roll') { g.rolls++; afterDice(g, p, dice()); }
  else if (a.type === 'pick') afterDice(g, p, g.choices![a.index]);
  else if (a.type === 'move') doMove(g, p, a.token, g.dice!);
  else if (a.type === 'end') {
    gain(p, CONFIG.gain.turn); p.powersUsed = 0;
    const lead = Math.max(...g.players.map(progress));
    if (lead - progress(p) >= CONFIG.comebackGap) { gain(p, CONFIG.gain.comeback); say(g, 'achievement', `💪 ${p.name}: comeback bonus (+${CONFIG.gain.comeback} energy)`, p.id); }
    if (g.extra) { g.extra = false; say(g, 'turn', `${p.name} gets an extra turn!`, p.id); }
    else { p.streak = 0; g.turn = (g.turn + 1) % g.players.length; g.turnCount++; g.sixes = 0; say(g, 'turn', `${cur(g).name}'s turn`, cur(g).id); }
    g.phase = 'roll'; g.choices = null;
  } else {
    const def = POWERS[a.power], t = g.players.find((x) => x.id === a.target);
    p.energy -= def.cost; p.powersUsed++;
    switch (a.power) {
      case 'shield': p.shields[a.token!] = true; say(g, 'power', `${p.name} shielded token ${a.token! + 1}! 🛡️`, p.id, 'shield'); break;
      case 'extraTurn': p.pendingExtra = true; say(g, 'power', `${p.name} queued an Extra Turn after their next move.`, p.id, 'extraTurn'); break;
      case 'restore': p.restoreUses--; gain(p, def.amount!); say(g, 'power', `${p.name} restored ${def.amount} energy.`, p.id, 'restore'); break;
      case 'doubleDice': {
        g.rolls++; g.choices = [dice(), dice()]; g.dice = null; g.phase = 'pick';
        say(g, 'power', `${p.name} rolled Double Dice: ${g.choices[0]} and ${g.choices[1]}`, p.id, 'doubleDice'); break;
      }
      case 'lightning': case 'teleport': {
        const i = a.token!, s = p.tokens[i];
        const to = a.power === 'lightning' ? s + def.amount! : nextSafeStep(p, s);
        say(g, 'power', `${p.name} used ${def.name} on token ${i + 1}`, p.id, a.power);
        resolve(g, p, i, place(g, p, i, to));
        break;
      }
      case 'attack': {
        const j = attackable(t!);
        if (t!.shields[j]) { t!.shields[j] = false; say(g, 'power', `${p.name} attacked ${t!.name}, but the Shield held!`, p.id, 'attack'); }
        else { t!.tokens[j] = -1; say(g, 'power', `${p.name} attacked ${t!.name}: a token is sent back to base!`, p.id, 'attack'); }
        break;
      }
    }
  }
  return { state: g };
}
