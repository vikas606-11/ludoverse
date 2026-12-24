import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

interface ToastProps {
  id: number;
  text: string;
  kind: string;
  onRemove: (id: number) => void;
}

export function Toast({ id, text, kind, onRemove }: ToastProps) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => { setVisible(false); }, 3500);
    return () => clearTimeout(t);
  }, []);
  if (!visible) return null;
  return (
    <div
      className={cn(
        'flex items-center gap-3 px-4 py-3 rounded-xl border shadow-xl animate-slide',
        kind === 'capture' ? 'border-red-500/30 bg-red-500/10 text-red-300' :
        kind === 'win' ? 'border-yellow-400/30 bg-yellow-400/10 text-yellow-300' :
        kind === 'power' ? 'border-purple-500/30 bg-purple-500/10 text-purple-300' :
        kind === 'tile' ? 'border-green-400/30 bg-green-500/10 text-green-300' :
        'border-line bg-panel text-txt'
      )}
    >
      <span className="text-lg">{kind === 'capture' ? '💥' : kind === 'win' ? '🏆' : kind === 'power' ? '⚡' : kind === 'tile' ? '🔋' : 'ℹ️'}</span>
      <span className="text-sm font-medium">{text}</span>
      <button onClick={() => onRemove(id)} className="ml-auto opacity-50 hover:opacity-100">✕</button>
    </div>
  );
}
