import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/primitives/Button';
import type { Turn } from '@/lib/api/types';
import { cn } from '@/lib/utils/cn';
import { Answer } from './Answer';

/**
 * One exchange, set as a document rather than a pair of bubbles: the question
 * is a short sans heading, the answer sits underneath in serif. No avatars, no
 * role labels.
 */
export function ConversationTurn({
  turn,
  activePassageId,
  onCitationClick,
  onRetry,
}: {
  turn: Turn;
  activePassageId: string | null;
  onCitationClick: (passageId: string) => void;
  onRetry: () => void;
}) {
  const isStreaming = turn.state === 'streaming';
  const citedPassages = turn.citations
    .map((citation) => ({
      citation,
      passage: turn.passages.find((candidate) => candidate.id === citation.passageId),
    }))
    .filter(
      (
        entry,
      ): entry is { citation: typeof entry.citation; passage: NonNullable<typeof entry.passage> } =>
        Boolean(entry.passage),
    );

  return (
    <article className="animate-slide-up border-b border-border py-8 first:pt-6 last:border-b-0">
      <h3 className="font-sans text-question font-semibold text-ink">{turn.question}</h3>

      {turn.confidence === 'low' && turn.state === 'complete' && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-sm bg-amber-tint px-1.5 py-0.5 text-sm text-amber">
          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber" />
          Partly supported — read the sources before relying on this
        </p>
      )}

      <div
        className="mt-3"
        // The answer arrives a token at a time; announce it once it settles.
        aria-live="polite"
        aria-busy={isStreaming}
      >
        {turn.state === 'error' ? (
          <div>
            <p className="font-serif text-answer text-ink">The answer could not be generated.</p>
            {turn.errorMessage && <p className="mt-1 text-base text-muted">{turn.errorMessage}</p>}
            <Button size="sm" className="mt-3" onClick={onRetry}>
              <RotateCcw size={16} aria-hidden />
              Try again
            </Button>
          </div>
        ) : turn.state === 'no_answer' ? (
          <div>
            <p className="font-serif text-answer text-ink">No answer in the selected documents.</p>
            <p className="mt-1 text-base text-muted">
              {turn.documentIds.length > 0
                ? 'Try clearing the document selection to search everything.'
                : 'Nothing indexed covers this question.'}
            </p>
          </div>
        ) : turn.answer ? (
          <Answer
            text={turn.answer}
            citations={turn.citations}
            passages={turn.passages}
            activePassageId={activePassageId}
            onCitationClick={onCitationClick}
            trailing={isStreaming ? <StreamingCaret /> : undefined}
          />
        ) : (
          <ThinkingLine />
        )}
      </div>

      {citedPassages.length > 0 && !isStreaming && (
        <footer className="mt-5">
          <h4 className="font-mono text-meta uppercase tracking-wider text-muted">Sources</h4>
          <ul className="mt-2 space-y-1">
            {citedPassages.map(({ citation, passage }) => (
              <li key={citation.marker}>
                <button
                  type="button"
                  onClick={() => onCitationClick(passage.id)}
                  className={cn(
                    'group flex w-full items-baseline gap-2 rounded px-1 py-0.5 text-left',
                    'transition-colors duration-fast ease-out hover:bg-panel-subtle',
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex h-4 min-w-4 items-center justify-center rounded-sm px-1',
                      'font-sans text-meta font-medium tabular-nums',
                      activePassageId === passage.id
                        ? 'bg-accent text-accent-on'
                        : 'bg-accent-tint text-accent',
                    )}
                  >
                    {citation.marker}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono text-meta text-muted">
                    {passage.filename} · p. {passage.page}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </footer>
      )}
    </article>
  );
}

/** A thin accent block that blinks while tokens are still arriving. */
function StreamingCaret() {
  return (
    <span
      aria-hidden
      className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[0.15em] animate-caret bg-accent"
    />
  );
}

/** The gap between sending and the first token. */
function ThinkingLine() {
  return (
    <p className="flex items-center gap-2 text-base text-muted">
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className="h-1 w-1 animate-pulse rounded-full bg-faint"
            style={{ animationDelay: `${dot * 160}ms` }}
          />
        ))}
      </span>
      Reading the documents
    </p>
  );
}
