import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { IconButton } from '@/components/primitives/IconButton';
import { getPassage } from '@/lib/api/client';
import type { Passage } from '@/lib/api/types';
import { useConversationStore } from '@/store/conversation';
import { PassageText } from './PassageText';

/**
 * Resolves the passage from the turn that cited it, and only falls back to the
 * network when it is not there — so opening a citation is normally instant.
 */
function usePassage(passageId: string): {
  passage: Passage | undefined;
  isPending: boolean;
  isError: boolean;
} {
  const cached = useConversationStore((state) =>
    state.turns.flatMap((turn) => turn.passages).find((passage) => passage.id === passageId),
  );

  const query = useQuery({
    queryKey: ['passage', passageId],
    queryFn: () => getPassage(passageId),
    enabled: !cached,
  });

  return {
    passage: cached ?? query.data,
    isPending: !cached && query.isPending,
    isError: !cached && query.isError,
  };
}

export function SourcePanelContent({
  passageId,
  marker,
  onClose,
}: {
  passageId: string;
  /** The citation number this passage was opened from, if known. */
  marker: number | null;
  onClose: () => void;
}) {
  const { passage, isPending, isError } = usePassage(passageId);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <div className="flex min-w-0 items-center gap-2">
          {marker !== null && (
            <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-sm bg-accent-tint px-1 font-sans text-meta font-medium tabular-nums text-accent">
              {marker}
            </span>
          )}
          {/* The filename truncates; the page number never does. */}
          <h2
            className="flex min-w-0 items-baseline font-mono text-meta text-muted"
            title={passage ? `${passage.filename} · p. ${passage.page}` : undefined}
          >
            {passage ? (
              <>
                <span className="truncate">{passage.filename}</span>
                {/* whitespace-pre keeps the real spaces, so the heading still
                    reads correctly when copied or announced. */}
                <span className="shrink-0 whitespace-pre"> · p. {passage.page}</span>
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
        {isPending && (
          <div className="space-y-2" aria-hidden>
            {[94, 100, 88, 97, 62].map((width, index) => (
              <div
                key={index}
                className="h-3 rounded-sm bg-border"
                style={{ width: `${width}%` }}
              />
            ))}
          </div>
        )}

        {isError && (
          <div>
            <p className="font-serif text-answer text-ink">This passage is no longer available.</p>
            <p className="mt-1 text-base text-muted">
              Its document may have been removed or re-indexed since the answer was written.
            </p>
          </div>
        )}

        {passage && <PassageText passage={passage} />}
      </div>
    </div>
  );
}
