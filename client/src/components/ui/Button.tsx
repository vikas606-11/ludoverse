import { type ButtonHTMLAttributes, forwardRef } from 'react';
import { cn } from '@/lib/utils';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost' | 'outline' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', disabled, ...props }, ref) => {
    const base = 'rounded-xl font-semibold transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed';
    const variants = {
      primary: 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-[0_0_18px_rgba(168,85,247,.5)] hover:shadow-[0_0_28px_rgba(236,72,153,.8)] hover:-translate-y-[1px]',
      ghost: 'bg-transparent border border-line text-txt hover:bg-[rgba(167,139,250,.15)]',
      outline: 'border border-line text-txt bg-transparent hover:bg-white/5',
      danger: 'bg-red-600/20 border border-red-500/30 text-red-400 hover:bg-red-600/40 hover:border-red-500',
    };
    const sizes = {
      sm: 'px-4 py-2 text-sm',
      md: 'px-6 py-3 text-base',
      lg: 'px-8 py-4 text-lg',
    };
    return (
      <button ref={ref} className={cn(base, variants[variant], sizes[size], className)} disabled={disabled} {...props} />
    );
  }
);
Button.displayName = 'Button';
