import type { DocumentStatus } from '@/lib/api/types';
import { cn } from '@/lib/utils/cn';

const copy: Record<DocumentStatus, { word: string; dot: string; text: string }> = {
  pending: { word: 'Queued', dot: 'bg-faint', text: 'text-muted' },
  processing: { word: 'Indexing', dot: 'bg-amber', text: 'text-amber' },
  ready: { word: 'Ready', dot: 'bg-green', text: 'text-green' },
  failed: { word: 'Failed', dot: 'bg-red', text: 'text-red' },
};

/**
 * Status is never colour alone — the dot always travels with its word, so it
 * reads the same to anyone who cannot separate the hues.
 */
export function StatusDot({ status, className }: { status: DocumentStatus; className?: string }) {
  const { word, dot, text } = copy[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm', text, className)}>
      <span
        aria-hidden
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full',
          dot,
          status === 'processing' && 'animate-pulse',
        )}
      />
      {word}
    </span>
  );
}
