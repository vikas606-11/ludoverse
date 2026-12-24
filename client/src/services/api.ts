/** Same-origin read-only HTTP API; dev requests are proxied by Vite. */
export interface RoomInfo {
  code: string;
  started: boolean;
  seats: Array<{ id: string; name: string; connected: boolean; host: boolean }>;
}

export interface MatchRecord {
  code: string;
  at: string;
  winner: string | null;
  turns: number;
  players: Array<{ name: string; color: string; home: number; captures: number }>;
}

class ApiClient {
  private baseURL: string;

  constructor(baseURL: string = '') {
    this.baseURL = baseURL;
  }

  async getMatches(): Promise<MatchRecord[]> {
    try {
      const res = await fetch(`${this.baseURL}/api/matches`);
      if (!res.ok) return [];
      return res.json();
    } catch {
      return [];
    }
  }

  async healthCheck(): Promise<{ status: string }> {
    try {
      const res = await fetch(`${this.baseURL}/health`);
      return res.json();
    } catch {
      return { status: 'offline' };
    }
  }
}

export const api = new ApiClient();
