import { useMemo } from 'react';
import { CONFIG } from '@/shared/config';
import { cn } from '@/lib/utils';

interface EnergyMeterProps {
  energy: number;
  maxEnergy?: number;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function EnergyMeter({ energy, maxEnergy = CONFIG.maxEnergy, label = 'Energy', size = 'md' }: EnergyMeterProps) {
  const pct = useMemo(() => Math.max(0, Math.min(100, (energy / maxEnergy) * 100)), [energy, maxEnergy]);
  const sizes = { sm: 'h-1 px-2', md: 'h-2 px-3', lg: 'h-3 px-4' };
  return (
    <div className={cn('flex items-center gap-2', size === 'sm' ? 'text-xs' : size === 'md' ? 'text-sm' : 'text-base')}>
      <span className="font-medium">{label}</span>
      <div className="flex-1 bg-black/40 rounded-full overflow-hidden border border-white/10">
        <div
          className="h-full bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500 transition-all duration-500 ease-out shadow-[0_0_12px_rgba(168,85,247,.6)]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="font-mono font-bold w-12 text-right">{Math.round(energy)}/{maxEnergy}</span>
    </div>
  );
}
