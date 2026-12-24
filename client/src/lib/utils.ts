import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function getColorIcon(color: string): string {
  const icons: Record<string, string> = { red: '🐉', blue: '🦅', green: '🐺', yellow: '🦁' };
  return icons[color] ?? '●';
}

export function getColorHex(color: string): string {
  const hex: Record<string, string> = { red: '#ef4444', blue: '#3b82f6', green: '#22c55e', yellow: '#eab308' };
  return hex[color] ?? '#94a3b8';
}
