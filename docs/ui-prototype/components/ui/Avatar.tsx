import { type HTMLAttributes, forwardRef } from 'react';
import { cn } from '@/lib/utils';

interface AvatarProps extends HTMLAttributes<HTMLDivElement> {
  src?: string;
  label?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Avatar = forwardRef<HTMLDivElement, AvatarProps>(
  ({ className, src, label = 'U', size = 'md', ...props }, ref) => {
    const sizes = { sm: 'w-8 h-8 text-xs', md: 'w-10 h-10 text-sm', lg: 'w-12 h-12 text-base', xl: 'w-16 h-16 text-xl' };
    return (
      <div
        ref={ref}
        className={cn('flex-shrink-0 rounded-full flex items-center justify-center font-bold border border-line bg-gradient-to-br from-purple-600 to-pink-600 text-white shadow-lg', sizes[size], className)}
        {...props}
        aria-label={label}
      >
        {src ? <img src={src} alt={label} className="w-full h-full rounded-full object-cover" /> : label}
      </div>
    );
  }
);
Avatar.displayName = 'Avatar';
