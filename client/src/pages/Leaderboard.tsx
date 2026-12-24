import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface LeaderboardProps {
  go: (screen: any) => void;
}

export function Leaderboard({ go }: LeaderboardProps) {
  const leaders = [
    { rank: 1, name: 'Nova', level: 24, winRate: 92, matches: 148, avatar: '👑' },
    { rank: 2, name: 'Zephyr', level: 21, winRate: 87, matches: 112, avatar: '⚡' },
    { rank: 3, name: 'Kairo', level: 19, winRate: 83, matches: 96, avatar: '🎯' },
    { rank: 4, name: 'Lyra', level: 17, winRate: 79, matches: 84, avatar: '🌙' },
    { rank: 5, name: 'Onyx', level: 15, winRate: 74, matches: 67, avatar: '💎' },
    { rank: 6, name: 'Vex', level: 13, winRate: 71, matches: 53, avatar: '🔥' },
    { rank: 7, name: 'Juno', level: 11, winRate: 68, matches: 41, avatar: '✨' },
    { rank: 8, name: 'Rook', level: 9, winRate: 65, matches: 38, avatar: '🏰' },
  ];

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-txt">
      <div className="flex items-center gap-3 mb-8">
        <Button variant="ghost" size="sm" onClick={() => go({ name: 'landing' })}>
          ← Back
        </Button>
      </div>

      <Card className="w-full max-w-2xl">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold cinzel">Leaderboard</h2>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm">Global</Button>
            <Button variant="ghost" size="sm">Friends</Button>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-line bg-black/20">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-line bg-black/30">
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase">#</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase">Player</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase">Level</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase">Win Rate</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase">Matches</th>
              </tr>
            </thead>
            <tbody>
              {leaders.map((l) => (
                <tr key={l.name} className={`border-b border-white/5 ${l.rank <= 3 ? 'bg-purple-500/10' : ''}`}>
                  <td className="px-4 py-3 font-mono font-bold">
                    {l.rank <= 3 ? ['🥇', '🥈', '🥉'][l.rank - 1] : l.rank}
                  </td>
                  <td className="px-4 py-3 flex items-center gap-2">
                    <span className="text-xl">{l.avatar}</span>
                    <span className="font-medium">{l.name}</span>
                  </td>
                  <td className="px-4 py-3 font-mono">{l.level}</td>
                  <td className="px-4 py-3 font-mono text-green-400">{l.winRate}%</td>
                  <td className="px-4 py-3 font-mono">{l.matches}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Button variant="ghost" className="w-full mt-6" onClick={() => go({ name: 'landing' })}>
          Back to Lobby
        </Button>
      </Card>
    </div>
  );
}
