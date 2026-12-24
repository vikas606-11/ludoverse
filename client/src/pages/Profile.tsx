import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';

interface ProfileProps {
  go: (screen: any) => void;
  player: {
    name: string;
    level: number;
    xp: number;
    xpToNext: number;
    rank: string;
    winRate: number;
    totalMatches: number;
    wins: number;
    achievements: string[];
    cosmetics: { tokenSkin: string; diceSkin: string; boardTheme: string; avatar: string };
  };
}

export function Profile({ go, player }: ProfileProps) {
  const pct = (player.xp / player.xpToNext) * 100;
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-txt">
      <div className="flex items-center gap-3 mb-8">
        <Button variant="ghost" size="sm" onClick={() => go({ name: 'landing' })}>
          ← Back
        </Button>
      </div>

      <Card className="w-full max-w-md text-center">
        <div className="mb-6">
          <Avatar size="xl" label={player.cosmetics.avatar} />
          <div className="mt-4">
            <div className="text-2xl font-bold cinzel">{player.name}</div>
            <div className="text-purple-300 text-sm font-medium">Level {player.level} · {player.rank}</div>
            <div className="text-gray-400 text-xs mt-1">{player.totalMatches} matches · {Math.round(player.winRate)}% win rate</div>
          </div>
        </div>

        <div className="mb-6">
          <div className="w-full bg-black/40 rounded-full h-2 mb-2 overflow-hidden border border-white/10">
            <div className="h-full bg-gradient-to-r from-purple-500 to-pink-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="text-xs text-gray-400 flex justify-between">
            <span>XP {player.xp}</span>
            <span>{player.xpToNext} to next level</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-black/20 rounded-xl p-3 border border-white/5">
            <div className="text-xs text-gray-400">Wins</div>
            <div className="text-xl font-bold">{player.wins}</div>
          </div>
          <div className="bg-black/20 rounded-xl p-3 border border-white/5">
            <div className="text-xs text-gray-400">Win Rate</div>
            <div className="text-xl font-bold">{Math.round(player.winRate)}%</div>
          </div>
        </div>

        <div className="space-y-3 mb-6">
          <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider text-left">Achievements ({player.achievements.length})</h4>
          <div className="flex flex-wrap gap-2 justify-center">
            {player.achievements.map((a) => (
              <span key={a} className="px-3 py-1.5 rounded-full border border-purple-500/30 bg-purple-500/10 text-purple-300 text-xs font-medium">
                {a}
              </span>
            ))}
            {player.achievements.length === 0 && <span className="text-xs text-gray-500">None yet — keep playing!</span>}
          </div>
        </div>

        <div className="space-y-3 mb-6">
          <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider text-left">Cosmetics</h4>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-black/20 rounded-lg p-2 border border-white/5 text-xs">
              <div className="text-gray-400 mb-1">Token Skin</div>
              <div className="text-purple-300">{player.cosmetics.tokenSkin}</div>
            </div>
            <div className="bg-black/20 rounded-lg p-2 border border-white/5 text-xs">
              <div className="text-gray-400 mb-1">Dice Skin</div>
              <div className="text-purple-300">{player.cosmetics.diceSkin}</div>
            </div>
            <div className="bg-black/20 rounded-lg p-2 border border-white/5 text-xs">
              <div className="text-gray-400 mb-1">Board Theme</div>
              <div className="text-purple-300">{player.cosmetics.boardTheme}</div>
            </div>
            <div className="bg-black/20 rounded-lg p-2 border border-white/5 text-xs">
              <div className="text-gray-400 mb-1">Avatar</div>
              <div className="text-purple-300">{player.cosmetics.avatar}</div>
            </div>
          </div>
        </div>

        <Button variant="ghost" className="w-full" onClick={() => go({ name: 'landing' })}>
          Back to Lobby
        </Button>
      </Card>
    </div>
  );
}
