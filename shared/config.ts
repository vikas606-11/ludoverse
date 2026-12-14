import type { ColorId, PowerId } from './types';

export const FINISH = 56;      // token step value when home
export const TRACK_LAST = 50;  // last step on the shared track (51..55 = home column)

/** ALL tunable game rules live here. */
export const CONFIG = {
  tokensPerPlayer: 4,
  trackLength: 52,
  enterRoll: 6,
  sixGivesExtraTurn: true,
  captureGivesExtraTurn: true,
  finishGivesExtraTurn: true,
  maxConsecutiveSixes: 3,
  autoMoveSingle: true,
  maxEnergy: 100,
  startEnergy: 100,
  gain: { turn: 5, capture: 10, energyTile: 15, home: 10, streak: 5, comeback: 5 },
  comebackGap: 60,
  maxPowersPerTurn: 2,
  powerTileFallbackEnergy: 10,
  /** board squares (absolute 0..51) where tokens cannot be captured */
  safe: [0, 13, 26, 39, 8, 21, 34, 47],
  special: { energy: [4, 17, 30, 43], power: [10, 23, 36, 49] },
};

/** Absolute track index where each colour enters the board (clockwise: red, green, yellow, blue). */
export const START: Record<ColorId, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
export const COLORS: ColorId[] = ['red', 'blue', 'green', 'yellow'];
export const COLOR_HEX: Record<ColorId, string> = { red: '#ef4444', blue: '#3b82f6', green: '#22c55e', yellow: '#eab308' };
export const TOKEN_ICON: Record<ColorId, string> = { red: '🐉', blue: '🦅', green: '🐺', yellow: '🦁' };

export interface PowerDef { name: string; cost: number; icon: string; desc: string; target?: boolean; token?: boolean; amount?: number; uses?: number }
export const POWERS: Record<PowerId, PowerDef> = {
  lightning: { name: 'Lightning Move', cost: 20, icon: '⚡', desc: 'Pick a token: move it 3 extra steps.', token: true, amount: 3 },
  shield: { name: 'Shield', cost: 15, icon: '🛡️', desc: 'Pick a token: it survives one capture.', token: true },
  attack: { name: 'Attack', cost: 25, icon: '⚔️', desc: "Send an opponent's most advanced exposed token to base.", target: true },
  doubleDice: { name: 'Double Dice', cost: 30, icon: '🎲', desc: 'Before rolling: roll two dice and keep one.' },
  teleport: { name: 'Teleport', cost: 40, icon: '🌀', desc: 'Pick a token: jump to the next safe square ahead.', token: true },
  restore: { name: 'Energy Restore', cost: 0, icon: '💖', desc: 'Restore 30 energy (2 uses per game).', amount: 30, uses: 2 },
  extraTurn: { name: 'Extra Turn', cost: 35, icon: '⏩', desc: 'Get another turn after your next move.' },
};
