import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { COLOR_HEX as CH, TOKEN_ICON } from '@/shared/config';
import type { ColorId } from '@/shared/types';

interface MatchResultProps {
  match: {
    winner: string;
    players: Array<{ id: string; name: string; color: string; home: number; captures: number; energy: number; score: number }>;
    xpGained: number;
    achievements: string[];
  };
  onRematch: () => void;
  onLobby: () => void;
}

export function MatchResult({ match, onRematch, onLobby }: MatchResultProps) {
  const ranked = [...match.players].sort((a, b) => b.score - a.score);
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-txt">
      <div className="flex flex-col items-center gap-4 mb-6">
        <div className="text-5xl font-black cinzel tracking-tighter bg-gradient-to-r from-red-400 via-blue-400 to-green-400 -webkit-background-clip-text text-transparent drop-shadow-[0_0_20px_rgba(167,139,250,.6)]">
          LudoVerse
        </div>
        <div className="text-3xl font-bold cinzel text-purple-300">🏆 Match Complete</div>
      </div>

      <Card className="w-full max-w-2xl">
        <div className="text-center mb-8">
          <div className="text-6xl mb-4">👑</div>
          <div className="text-2xl font-bold cinzel">{match.winner} wins!</div>
          <div className="text-green-400 mt-2">+{match.xpGained} XP gained</div>
        </div>

        <div className="space-y-3">
          {ranked.map((p, i) => (
            <div key={p.id} className="flex items-center gap-4 p-3 rounded-xl bg-black/20 border border-white/5">
              <div className="w-8 text-center font-bold">{i + 1}</div>
              <Avatar size="sm" label={TOKEN_ICON[p.color as ColorId]} style={{ background: (CH as Record<string, string>)[p.color] }} />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{p.name}</span>
                  {i === 0 && <span className="text-yellow-400 text-xs">WINNER</span>}
                </div>
                <div className="text-xs text-gray-400 flex gap-4">
                  <span>🏠 {p.home}/4</span>
                  <span>⚔️ {p.captures}</span>
                  <span>⚡ {p.energy}</span>
                  <span>⭐ {p.score}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {match.achievements.length > 0 && (
          <div className="mt-6 p-4 rounded-xl border border-yellow-400/20 bg-yellow-400/5">
            <h4 className="text-sm font-bold text-yellow-300 mb-3 flex items-center gap-2">🏅 Achievements Unlocked</h4>
            <div className="flex flex-wrap gap-2">
              {match.achievements.map((a) => (
                <span key={a} className="px-3 py-1 rounded-full border border-yellow-400/30 bg-yellow-400/10 text-yellow-300 text-xs font-medium">
                  {a}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 flex gap-3">
          <Button onClick={onRematch} className="flex-1">
            🔄 Rematch
          </Button>
          <Button variant="ghost" onClick={onLobby} className="flex-1">
            ↩ Lobby
          </Button>
        </div>
      </Card>
    </div>
  );
}
