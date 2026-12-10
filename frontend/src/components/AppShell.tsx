import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { PanelLeft } from 'lucide-react';
import { Conversation } from './conversation/Conversation';
import { DocumentsPanel } from './documents/DocumentsPanel';
import { SourcePanelContent } from './source/SourcePanelContent';
import { ThemeToggle } from './primitives/ThemeToggle';
import { useDocuments } from '@/lib/api/queries';
import { useConversationStore } from '@/store/conversation';
import { useUiStore } from '@/store/ui';
import { cn } from '@/lib/utils/cn';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/utils/useMediaQuery';

/** Desktop: three columns. Below lg: stacked, with the source panel as a sheet. */
export function AppShell() {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const source = useUiStore((state) => state.source);
  const closeSource = useUiStore((state) => state.closeSource);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const { data: docs } = useDocuments();

  // The marker that labels this passage in the answer it was opened from.
  const marker = useConversationStore((state) => {
    if (!source) return null;
    const turn = state.turns.find((candidate) => candidate.id === source.turnId);
    return (
      turn?.citations.find((citation) => citation.passageId === source.passageId)?.marker ?? null
    );
  });

  // On desktop the panel is a plain column, so it needs its own Escape handler.
  // The sheet gets one from Radix.
  useEffect(() => {
    if (!source || !isDesktop) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSource();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [source, isDesktop, closeSource]);

  return (
    <div className="flex h-dvh flex-col bg-paper">
      {/* Mobile chrome only; the desktop layout needs none. */}
      {!isDesktop && (
        <header className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3">
          <button
            type="button"
            onClick={() => setDocumentsOpen((open) => !open)}
            aria-expanded={documentsOpen}
            className="inline-flex items-center gap-2 rounded px-1 py-1 text-base text-ink"
          >
            <PanelLeft size={16} aria-hidden className="text-secondary" />
            Documents
            {docs && docs.length > 0 && (
              <span className="font-mono text-meta text-muted">{docs.length}</span>
            )}
          </button>
          <ThemeToggle />
        </header>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {(isDesktop || documentsOpen) && (
          <aside
            aria-label="Documents"
            className={cn(
              'shrink-0 border-border bg-panel',
              isDesktop ? 'w-col-documents border-r' : 'max-h-[50vh] overflow-hidden border-b',
            )}
          >
            <DocumentsPanel />
          </aside>
        )}

        <main className="min-h-0 min-w-0 flex-1">
          <Conversation />
        </main>

        {/* Desktop: the third column, sliding in from the right. */}
        {isDesktop && source && (
          <aside
            aria-label="Source"
            className="w-col-source shrink-0 animate-slide-in-right border-l border-border bg-panel"
          >
            <SourcePanelContent
              passageId={source.passageId}
              marker={marker}
              onClose={closeSource}
            />
          </aside>
        )}
      </div>

      {/* Below lg only: the same content as a bottom sheet. Mounted solely on
          mobile so it never traps focus or hides <main> from screen readers. */}
      {!isDesktop && (
        <Dialog.Root
          open={Boolean(source)}
          onOpenChange={(open) => {
            if (!open) closeSource();
          }}
        >
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 animate-fade-in bg-overlay" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-x-0 bottom-0 z-40 h-[70dvh] animate-sheet-up rounded-t-md border-t border-border bg-panel"
            >
              <Dialog.Title className="sr-only">Source</Dialog.Title>
              {source && (
                <SourcePanelContent
                  passageId={source.passageId}
                  marker={marker}
                  onClose={closeSource}
                />
              )}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </div>
  );
}
