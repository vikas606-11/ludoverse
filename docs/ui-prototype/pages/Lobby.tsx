import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { COLORS, COLOR_HEX, TOKEN_ICON } from '@/shared/config';

interface LobbyProps {
  go: (screen: any) => void;
  playerName?: string;
}

export function Lobby({ go, playerName }: LobbyProps) {
  const [mode, setMode] = useState<'classic' | 'power' | 'ranked' | 'tournament'>('classic');
  const [playerCount, setPlayerCount] = useState(2);
  const [vsAI, setVsAI] = useState(false);

  const modes = [
    { id: 'classic', label: 'Classic Ludo', desc: 'Traditional rules, no powers', icon: '🎲' },
    { id: 'power', label: 'Power Battle', desc: 'Energy, shields, attacks, combos', icon: '⚡' },
    { id: 'ranked', label: 'Ranked Arena', desc: 'Competitive matchmaking & ratings', icon: '🏆' },
    { id: 'tournament', label: 'Tournament', desc: 'Organized competitions & brackets', icon: '🏅' },
  ];

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-txt">
      <div className="flex items-center gap-3 mb-8">
        <div className="text-4xl font-black cinzel tracking-tighter bg-gradient-to-r from-red-400 via-blue-400 to-green-400 -webkit-background-clip-text text-transparent drop-shadow-[0_0_20px_rgba(167,139,250,.6)]">
          LudoVerse
        </div>
        <Button variant="ghost" size="sm" onClick={() => go({ name: 'landing' })}>
          ← Back
        </Button>
      </div>

      <Card className="w-full max-w-3xl">
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Mode selection */}
          <div className="lg:col-span-1 space-y-3">
            <h3 className="text-sm font-semibold cinzel text-purple-300 uppercase tracking-wider">Game Mode</h3>
            <div className="space-y-2">
              {modes.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMode(m.id as any)}
                  className={`w-full py-2 px-3 rounded-xl border transition-all font-medium text-left text-sm ${
                    mode === m.id
                      ? 'border-purple-500 bg-purple-500/10 text-purple-200 shadow-[0_0_12px_rgba(167,139,250,.3)]'
                      : 'border-white/10 text-gray-400 hover:border-white/30'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{m.icon}</span>
                    <span>{m.label}</span>
                  </span>
                  <span className="ml-auto text-[10px] opacity-60">{m.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Player setup */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold cinzel text-purple-300 uppercase tracking-wider">Players</h3>
              <div className="flex items-center gap-2">
                <button onClick={() => setPlayerCount(Math.max(2, playerCount - 1))} className="w-8 h-8 rounded-lg border border-white/10 hover:border-purple-500">−</button>
                <span className="w-8 text-center font-mono font-bold">{playerCount}</span>
                <button onClick={() => setPlayerCount(Math.min(4, playerCount + 1))} className="w-8 h-8 rounded-lg border border-white/10 hover:border-purple-500">+</button>
              </div>
            </div>

            <div className="bg-black/20 rounded-xl p-4 border border-white/5">
              <label className="flex items-center gap-3 cursor-pointer group">
                <input type="checkbox" className="accent-purple-500" checked={vsAI} onChange={(e) => setVsAI(e.target.checked)} />
                <span className="text-sm font-medium">Play against AI</span>
                <span className="ml-auto text-xs opacity-50 group-hover:opacity-75 transition-opacity">
                  {vsAI ? `4 - ${playerCount} AI opponents` : 'Local multiplayer'}
                </span>
              </label>
            </div>

            {Array.from({ length: playerCount }, (_, i) => (
              <div key={i} className="flex items-center gap-3 bg-black/10 rounded-lg p-3 border border-white/5">
                <Avatar size="md" label={TOKEN_ICON[COLORS[i]]} style={{ background: COLOR_HEX[COLORS[i]] as string }} />
                <div className="flex-1">
                  <div className="text-sm font-medium">{vsAI && i > 0 ? `CPU ${i}` : `Player ${i + 1}`}</div>
                  <div className="text-[10px] text-gray-500">{COLORS[i].toUpperCase()} · {TOKEN_ICON[COLORS[i]]}</div>
                </div>
                {!vsAI || i === 0 ? (
                  <input
                    defaultValue={i === 0 ? playerName : `Player ${i + 1}`}
                    className="w-full input-field text-sm"
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex items-center justify-between gap-4">
          <Button variant="ghost" onClick={() => go({ name: 'landing' })}>
            ← Back to Landing
          </Button>
          <Button
            className="w-full"
            onClick={() =>
              go({
                name: 'setup',
                mode,
                players: playerCount,
                vsAI,
                playerName,
              })
            }
          >
            {vsAI ? '🤖 Start vs AI' : '🎲 Start Game'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
