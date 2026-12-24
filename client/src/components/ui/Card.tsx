import { type HTMLAttributes, forwardRef } from 'react';
import { cn } from '@/lib/utils';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, padded = true, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('bg-panel border border-line rounded-2xl p-6 backdrop-blur-xl shadow-xl', padded ? 'p-6' : '', className)}
      {...props}
    />
  )
);
Card.displayName = 'Card';
