import { type HTMLAttributes, forwardRef } from 'react';
import { cn } from '@/lib/utils';

interface PanelProps extends HTMLAttributes<HTMLDivElement> {}

export const Panel = forwardRef<HTMLDivElement, PanelProps>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('bg-panel border border-line rounded-xl p-4 backdrop-blur-lg shadow-lg', className)} {...props} />
));
Panel.displayName = 'Panel';
