import fs from 'fs';
import path from 'path';
import type { MatchRecord, MatchRepository } from './match-repository';

/** Local-development store: a JSON file. Not safe for multiple instances. */
export class FileMatchRepository implements MatchRepository {
  private file: string;
  constructor(private dir: string, private keep = 500) { this.file = path.join(dir, 'matches.json'); }

  private read(): MatchRecord[] {
    try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return []; }
  }
  async save(match: MatchRecord): Promise<void> {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify([...this.read(), match].slice(-this.keep), null, 2));
  }
  async recent(limit: number): Promise<MatchRecord[]> {
    return this.read().slice(-limit).reverse();
  }
}
