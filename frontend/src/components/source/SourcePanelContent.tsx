import { X } from 'lucide-react';
import { IconButton } from '@/components/primitives/IconButton';
import type { Citation } from '@/lib/api/types';

/**
 * The cited passage.
 *
 * A citation arrives carrying its own filename, page and snippet, so opening
 * one needs no further request — the panel is populated the moment it appears.
 */
export function SourcePanelContent({
  citation,
  onClose,
}: {
  citation: Citation | null;
  onClose: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <div className="flex min-w-0 items-center gap-2">
          {citation && (
            <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-sm bg-accent-tint px-1 font-sans text-meta font-medium tabular-nums text-accent">
              {citation.n}
            </span>
          )}
          {/* The filename truncates; the page number never does. */}
          <h2
            className="flex min-w-0 items-baseline font-mono text-meta text-muted"
            title={citation ? `${citation.filename} · p. ${citation.page}` : undefined}
          >
            {citation ? (
              <>
                <span className="truncate">{citation.filename}</span>
                <span className="shrink-0 whitespace-pre"> · p. {citation.page}</span>
              </>
            ) : (
              'Source'
            )}
          </h2>
        </div>
        <IconButton label="Close source" onClick={onClose}>
          <X size={16} aria-hidden />
        </IconButton>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {citation ? (
          <p className="whitespace-pre-wrap font-serif text-answer text-ink">{citation.snippet}</p>
        ) : (
          <div>
            <p className="font-serif text-answer text-ink">This source is no longer available.</p>
            <p className="mt-1 text-base text-muted">
              Its document may have been removed since the answer was written.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
