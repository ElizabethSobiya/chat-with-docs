import { useEffect, useRef } from 'react';
import { useDocuments } from '@/lib/api/queries';
import { useConversationStore } from '@/store/conversation';
import { useUiStore } from '@/store/ui';
import { Composer } from './Composer';
import { ConversationTurn } from './ConversationTurn';

export function Conversation() {
  const { data: docs } = useDocuments();
  const turns = useConversationStore((state) => state.turns);
  const controller = useConversationStore((state) => state.controller);
  const ask = useConversationStore((state) => state.ask);
  const stop = useConversationStore((state) => state.stop);
  const retry = useConversationStore((state) => state.retry);

  const selectedIds = useUiStore((state) => state.selectedDocumentIds);
  const source = useUiStore((state) => state.source);
  const openSource = useUiStore((state) => state.openSource);

  const scrollRef = useRef<HTMLDivElement>(null);
  const lastTurnId = turns.at(-1)?.id;

  // Bring a new question into view; mid-stream growth is left alone so reading
  // is never yanked out from under the user.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [lastTurnId]);

  const readyDocs = docs?.filter((doc) => doc.status === 'ready') ?? [];
  const indexingCount =
    docs?.filter((doc) => doc.status === 'pending' || doc.status === 'processing').length ?? 0;

  const disabledReason =
    readyDocs.length === 0
      ? indexingCount > 0
        ? indexingCount === 1
          ? 'One document is still indexing'
          : `${indexingCount} documents are still indexing`
        : 'Add a document to ask a question'
      : undefined;

  const scopeNote =
    selectedIds.length === 0
      ? `Searching all ${readyDocs.length === 1 ? 'document' : `${readyDocs.length} documents`}`
      : `Searching ${selectedIds.length} selected ${selectedIds.length === 1 ? 'document' : 'documents'}`;

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-6">
        <div className="mx-auto max-w-reading">
          {turns.length === 0 ? (
            <FirstRun hasDocuments={readyDocs.length > 0} indexingCount={indexingCount} />
          ) : (
            turns.map((turn) => (
              <ConversationTurn
                key={turn.id}
                turn={turn}
                activeCitation={source?.turnId === turn.id ? source.n : null}
                onCitationClick={(n) => openSource({ n, turnId: turn.id })}
                onRetry={() => void retry(turn.id)}
              />
            ))
          )}
        </div>
      </div>

      <Composer
        // The API requires an explicit scope, so "search everything" is
        // resolved to every ready document here rather than sent as empty.
        onSubmit={(question) =>
          void ask(question, selectedIds.length > 0 ? selectedIds : readyDocs.map((doc) => doc.id))
        }
        onStop={stop}
        isStreaming={controller !== null}
        disabled={readyDocs.length === 0}
        disabledReason={disabledReason}
        scopeNote={scopeNote}
      />
    </div>
  );
}

/** First run. Left-aligned and quiet — no hero. */
function FirstRun({
  hasDocuments,
  indexingCount,
}: {
  hasDocuments: boolean;
  indexingCount: number;
}) {
  return (
    <div className="max-w-md py-10">
      <h2 className="font-sans text-title font-semibold text-ink">
        {hasDocuments ? 'Ask a question' : 'Add a document to begin'}
      </h2>
      <p className="mt-2 font-serif text-answer text-secondary">
        {hasDocuments
          ? 'Answers are drawn only from the documents on the left, and every claim carries a numbered source you can open and read in full.'
          : 'Drop a PDF, Word file, or plain text into the panel on the left. Once it is indexed you can ask questions about it.'}
      </p>
      {indexingCount > 0 && (
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm text-amber">
          <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber" />
          {indexingCount === 1
            ? 'One document is indexing'
            : `${indexingCount} documents are indexing`}
        </p>
      )}
    </div>
  );
}
