import { useEffect } from 'react';
import { useDeleteDocument, useDocuments, useUploadDocuments } from '@/lib/api/queries';
import { useUiStore } from '@/store/ui';
import { useUploadsStore } from '@/store/uploads';
import { Button } from '@/components/primitives/Button';
import { ThemeToggle } from '@/components/primitives/ThemeToggle';
import { DocumentRow } from './DocumentRow';
import { DropZone } from './DropZone';
import { UploadRow } from './UploadRow';

function SkeletonRows() {
  return (
    <ul className="space-y-1" aria-hidden>
      {[0, 1, 2].map((row) => (
        <li key={row} className="px-2 py-2">
          <div className="flex items-start gap-2">
            <div className="h-4 w-4 rounded-sm bg-border" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3 rounded-sm bg-border" style={{ width: `${70 - row * 12}%` }} />
              <div className="h-2 w-16 rounded-sm bg-border" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function DocumentsPanel() {
  const { data: docs, isPending, isError, error, refetch, isFetching } = useDocuments();
  const upload = useUploadDocuments();
  const remove = useDeleteDocument();

  const uploads = useUploadsStore((state) => state.uploads);
  const dismissUpload = useUploadsStore((state) => state.remove);

  const selectedIds = useUiStore((state) => state.selectedDocumentIds);
  const toggleDocument = useUiStore((state) => state.toggleDocument);
  const clearSelection = useUiStore((state) => state.clearSelection);
  const dropMissingSelections = useUiStore((state) => state.dropMissingSelections);

  // A deleted document must not linger in the question's scope.
  useEffect(() => {
    if (docs) dropMissingSelections(docs.map((doc) => doc.id));
  }, [docs, dropMissingSelections]);

  const readyCount = docs?.filter((doc) => doc.status === 'ready').length ?? 0;
  const isFirstRun = docs?.length === 0 && uploads.length === 0;

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <h2 className="text-base font-medium text-ink">Documents</h2>
        <div className="flex items-center gap-2">
          {isFetching && !isPending && (
            <span className="font-mono text-meta text-muted" role="status">
              Syncing
            </span>
          )}
          <ThemeToggle className="hidden lg:inline-flex" />
        </div>
      </header>

      <div className="shrink-0 px-3 pt-3">
        <DropZone onFiles={(files) => upload.mutate(files)} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-1 py-3">
        {isPending && <SkeletonRows />}

        {isError && (
          <div className="px-3 py-2">
            <p className="text-base text-ink">The document list could not be loaded.</p>
            <p className="mt-1 text-sm text-muted">
              {error instanceof Error ? error.message : 'Unknown error.'}
            </p>
            <Button size="sm" className="mt-2" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        )}

        {isFirstRun && (
          <div className="px-3 py-2">
            <p className="text-base text-ink">No documents yet</p>
            <p className="mt-1 text-sm text-secondary">
              Add a PDF, Word file, or plain text and it will be indexed for search.
            </p>
          </div>
        )}

        {(docs?.length || uploads.length > 0) && (
          <ul className="space-y-0.5">
            {uploads.map((item) => (
              <UploadRow key={item.id} upload={item} onDismiss={() => dismissUpload(item.id)} />
            ))}
            {docs?.map((doc) => (
              <DocumentRow
                key={doc.id}
                doc={doc}
                selected={selectedIds.includes(doc.id)}
                onToggle={() => toggleDocument(doc.id)}
                onDelete={() => remove.mutate(doc.id)}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Selection only. The composer states the search scope, so repeating it
          here would just be the same sentence twice on one screen. */}
      {selectedIds.length > 0 && (
        <footer className="flex h-10 shrink-0 items-center justify-between border-t border-border px-4">
          <p className="text-sm text-muted">
            {selectedIds.length} of {readyCount} selected
          </p>
          <button
            type="button"
            onClick={clearSelection}
            className="rounded text-sm text-accent transition-colors duration-fast ease-out hover:text-accent-hover"
          >
            Clear
          </button>
        </footer>
      )}
    </div>
  );
}
