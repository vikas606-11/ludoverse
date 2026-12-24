import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { COLORS, TOKEN_ICON, COLOR_HEX, POWERS, CONFIG } from '@/shared/config';

export function Landing({ go }: { go: (screen: any) => void }) {
  const [mode, setMode] = useState<'classic' | 'power'>('power');
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-txt">
      <div className="flex flex-col items-center gap-4 mb-8">
        <div className="text-6xl font-black cinzel tracking-tighter bg-gradient-to-r from-red-400 via-blue-400 to-green-400 -webkit-background-clip-text text-transparent drop-shadow-[0_0_20px_rgba(167,139,250,.6)]">
          LudoVerse
        </div>
        <div className="text-xl font-inter font-light tracking-widest text-purple-200 uppercase">The Power Board</div>
        <p className="text-gray-300 max-w-md text-center leading-relaxed">
          Classic four-player Ludo reimagined with strategic powers, energy management, competitive rankings, and intelligent AI opponents.
        </p>
      </div>

      <Card className="w-full max-w-2xl">
        <div className="grid md:grid-cols-2 gap-6 items-start">
          <div className="space-y-4">
            <h2 className="text-2xl font-bold cinzel">Choose your mode</h2>
            <div className="space-y-3">
              <button
                onClick={() => setMode('classic')}
                className={cn('w-full py-3 rounded-xl border transition-all font-medium text-left', mode === 'classic' ? 'border-purple-500 bg-purple-500/10 text-purple-200' : 'border-white/10 hover:border-white/30 text-gray-300')}
              >
                <span className="flex items-center gap-3">
                  <span className="text-xl">🎲</span>
                  <span>Classic Ludo</span>
                </span>
                <span className="ml-auto text-xs text-gray-500">Traditional rules, no powers</span>
              </button>
              <button
                onClick={() => setMode('power')}
                className={cn('w-full py-3 rounded-xl border transition-all font-medium text-left', mode === 'power' ? 'border-purple-500 bg-purple-500/10 text-purple-200' : 'border-white/10 hover:border-white/30 text-gray-300')}
              >
                <span className="flex items-center gap-3">
                  <span className="text-xl">⚡</span>
                  <span>Power Battle</span>
                </span>
                <span className="ml-auto text-xs text-gray-500">Energy, shields, attacks, and combos</span>
              </button>
            </div>
            <div className="pt-4 border-t border-white/10">
              <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Powers ({mode === 'power' ? 'enabled' : 'disabled'})</h3>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(POWERS).map(([id, p]) => (
                  <button key={id} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-black/20 border border-white/5 text-xs text-gray-300">
                    <span>{p.icon}</span>
                    <span>{p.name}</span>
                    <span className="ml-auto text-yellow-400">{p.cost ? p.cost + '⚡' : 'free'}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => go({ name: 'setup', mode, players: 2 })}
                className="btn-primary w-full"
              >
                👥 2 Players
              </button>
              <button
                onClick={() => go({ name: 'setup', mode, players: 3 })}
                className="btn-ghost w-full"
              >
                👥 3 Players
              </button>
              <button
                onClick={() => go({ name: 'setup', mode, players: 4 })}
                className="btn-primary w-full"
              >
                👥 4 Players
              </button>
              <button
                onClick={() => go({ name: 'setup', mode, players: 1, ai: true })}
                className="btn-ghost w-full"
              >
                🤖 vs AI
              </button>
            </div>
            <div className="pt-6 border-t border-white/10">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-gray-400 uppercase">How to Play</div>
                  <button onClick={() => go({ name: 'howto' })} className="mt-1 text-purple-300 hover:text-white underline decoration-purple-500/30 hover:decoration-purple-500">
                    Read the rules →
                  </button>
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-400">
                  <Avatar size="sm" label="LV" />
                  <span>Guest Play</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <div className="mt-8 flex gap-3">
        <button onClick={() => go({ name: 'profile' })} className="btn-ghost">
          👤 Profile
        </button>
        <button onClick={() => go({ name: 'leaderboard' })} className="btn-ghost">
          🏆 Leaderboard
        </button>
      </div>
    </div>
  );
}

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}
