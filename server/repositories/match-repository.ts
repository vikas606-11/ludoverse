export interface MatchPlayerRecord { name: string; color: string; home: number; captures: number }
export interface MatchRecord {
  code: string;
  at: string;
  winner?: string;
  turns: number;
  players: MatchPlayerRecord[];
}

export interface MatchRepository {
  save(match: MatchRecord): Promise<void>;
  /** Newest first. */
  recent(limit: number): Promise<MatchRecord[]>;
}
