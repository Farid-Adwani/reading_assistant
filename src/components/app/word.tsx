'use client';

import { cn } from '@/lib/utils';

type WordProps = {
  word: string;
  state: 'pending' | 'current' | 'correct' | 'incorrect';
};

export function Word({ word, state }: WordProps) {
  return (
    <span
      className={cn(
        'transition-all duration-300 rounded-md py-0.5 px-1 mx-[1px]',
        {
          'text-foreground/70': state === 'pending',
          'bg-primary/50 ring-2 ring-primary text-primary-foreground animate-pulse': state === 'current',
          'bg-green-500/80 text-white': state === 'correct',
          'bg-accent text-accent-foreground line-through decoration-2': state === 'incorrect',
        }
      )}
    >
      {word}
    </span>
  );
}
