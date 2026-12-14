export type ColorId = 'red' | 'blue' | 'green' | 'yellow';
export type PowerId = 'lightning' | 'shield' | 'attack' | 'doubleDice' | 'teleport' | 'restore' | 'extraTurn';
export type TileKind = 'energy' | 'power';
export type LogKind = 'roll' | 'move' | 'power' | 'capture' | 'tile' | 'turn' | 'win' | 'achievement';
/** Finite state machine: roll → (pick) → (move) → act → [end → next player]. Powers are allowed in any phase of your turn. */
export type Phase = 'roll' | 'pick' | 'move' | 'act' | 'over';

export interface PlayerSetup { id: string; name: string; color: ColorId; isAI: boolean }
export interface Player extends PlayerSetup {
  /** per token: -1 = in base, 0..50 = main track, 51..55 = home column, 56 = home */
  tokens: number[];
  shields: boolean[];
  energy: number; restoreUses: number; powersUsed: number; captures: number;
  streak: number; pendingExtra: boolean;
}
export interface LogEntry { id: number; turn: number; playerId: string | null; kind: LogKind; text: string; power?: PowerId }
export interface GameState {
  players: Player[]; turn: number; turnCount: number; phase: Phase; dice: number | null; choices: number[] | null;
  rolls: number; extra: boolean; sixes: number; winner: string | null; seq: number; log: LogEntry[];
}
export type Action =
  | { type: 'roll' } | { type: 'end' } | { type: 'move'; token: number } | { type: 'pick'; index: number }
  | { type: 'power'; power: PowerId; target?: string; token?: number };
