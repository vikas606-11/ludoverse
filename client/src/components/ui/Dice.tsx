import { useEffect, useState } from 'react';

const FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

interface DiceProps {
  value: number | null;
  rolling: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function Dice({ value, rolling, size = 'lg' }: DiceProps) {
  const [face, setFace] = useState(value ?? 1);
  useEffect(() => {
    if (!rolling) { if (value) setFace(value); return; }
    const t = setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 70);
    return () => clearInterval(t);
  }, [rolling, value]);
  const sizes = { sm: 'text-2xl', md: 'text-4xl', lg: 'text-6xl', xl: 'text-9xl' };
  return (
    <div
      className={`inline-flex items-center justify-center rounded-2xl border-2 border-line bg-black/20 p-4 shadow-[0_0_10px_rgba(167,139,250,.4)] ${sizes[size]} line-height-1 ${rolling ? 'animate-tumble' : ''}`}
    >
      {value || rolling ? FACES[face] : '🎲'}
    </div>
  );
}
