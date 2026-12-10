import { Trash2 } from 'lucide-react';
import { Checkbox } from '@/components/primitives/Checkbox';
import { IconButton } from '@/components/primitives/IconButton';
import type { Doc } from '@/lib/api/types';
import { cn } from '@/lib/utils/cn';
import { formatBytes, formatImageOnlyPages, formatPageCount } from '@/lib/utils/format';
import { StatusDot } from './StatusDot';

export function DocumentRow({
  doc,
  selected,
  onToggle,
  onDelete,
}: {
  doc: Doc;
  selected: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const pages = formatPageCount(doc.pageCount);

  return (
    <li
      className={cn(
        'group relative rounded px-2 py-2 transition-colors duration-fast ease-out',
        selected ? 'bg-accent-tint' : 'hover:bg-panel-subtle',
      )}
    >
      <div className="flex items-start gap-2">
        <span className="pt-0.5">
          <Checkbox
            checked={selected}
            onCheckedChange={onToggle}
            label={`Search ${doc.filename}`}
            // Only ready documents can be searched.
            className={doc.status === 'ready' ? undefined : 'invisible'}
          />
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-base text-ink" title={doc.filename}>
            {doc.filename}
          </p>

          <p className="mt-0.5 flex items-center gap-1.5 font-mono text-meta text-muted">
            {pages && <span>{pages}</span>}
            {pages && (
              <span aria-hidden className="text-faint">
                ·
              </span>
            )}
            <span>{formatBytes(doc.byteSize)}</span>
          </p>

          <div className="mt-1">
            <StatusDot status={doc.status} />
          </div>

          {/* Caveats are one line of muted text, never a banner. */}
          {doc.status === 'ready' && doc.imageOnlyPageCount > 0 && (
            <p className="mt-1 text-sm text-muted">
              {formatImageOnlyPages(doc.imageOnlyPageCount)}
            </p>
          )}
          {doc.status === 'failed' && doc.failureReason && (
            <p className="mt-1 text-sm text-muted">{doc.failureReason}</p>
          )}
        </div>

        <span className="opacity-0 transition-opacity duration-fast ease-out group-hover:opacity-100 group-focus-within:opacity-100">
          <IconButton label={`Remove ${doc.filename}`} onClick={onDelete}>
            <Trash2 size={16} aria-hidden />
          </IconButton>
        </span>
      </div>
    </li>
  );
}
