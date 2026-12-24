import { FINISH } from '../../shared/config';
import type { GameState } from '../../shared/types';
import type { MatchRecord, MatchRepository } from '../repositories/match-repository';

export function toMatchRecord(code: string, game: GameState, now: Date = new Date()): MatchRecord {
  return {
    code,
    at: now.toISOString(),
    winner: game.players.find((p) => p.id === game.winner)?.name,
    turns: game.turnCount,
    players: game.players.map((p) => ({
      name: p.name,
      color: p.color,
      home: p.tokens.filter((t) => t === FINISH).length,
      captures: p.captures,
    })),
  };
}

export class MatchService {
  constructor(private repo: MatchRepository) {}

  /** Never throws: a storage failure must not break a finished game. */
  async record(code: string, game: GameState): Promise<void> {
    try { await this.repo.save(toMatchRecord(code, game)); }
    catch (e) { console.error('match save failed', e); }
  }

  recent(limit = 20): Promise<MatchRecord[]> {
    return this.repo.recent(limit);
  }
}
