import { cn } from '@/lib/utils/cn';

/**
 * A small numbered chip in the accent colour. It is a button: activating it
 * opens the passage in the source panel.
 */
export function CitationChip({
  marker,
  filename,
  page,
  active,
  onClick,
}: {
  marker: number;
  filename: string;
  page: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Source ${marker}: ${filename}, page ${page}`}
      aria-pressed={active}
      className={cn(
        // Left margin only: a right margin leaves a gap before a following full stop.
        'ml-0.5 inline-flex h-4 min-w-4 translate-y-[-0.1em] items-center justify-center rounded-sm px-1',
        'align-baseline font-sans text-meta font-medium tabular-nums',
        'transition-colors duration-fast ease-out',
        active
          ? 'bg-accent text-accent-on'
          : 'bg-accent-tint text-accent hover:bg-accent-tint-strong',
      )}
    >
      {marker}
    </button>
  );
}
