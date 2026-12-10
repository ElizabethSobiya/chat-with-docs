import { X } from 'lucide-react';
import { IconButton } from '@/components/primitives/IconButton';
import type { Upload } from '@/store/uploads';
import { formatBytes } from '@/lib/utils/format';

/** An in-flight upload. Progress is inline, on the row, not in a toast. */
export function UploadRow({ upload, onDismiss }: { upload: Upload; onDismiss: () => void }) {
  const percent = Math.round(upload.progress * 100);
  const failed = upload.state === 'failed';

  return (
    <li className="rounded px-2 py-2">
      <div className="flex items-start gap-2">
        <span className="h-4 w-4 shrink-0" aria-hidden />

        <div className="min-w-0 flex-1">
          <p className="truncate text-base text-ink" title={upload.filename}>
            {upload.filename}
          </p>
          <p className="mt-0.5 font-mono text-meta text-muted">{formatBytes(upload.byteSize)}</p>

          {failed ? (
            <p className="mt-1 text-sm text-red">{upload.errorMessage ?? 'The upload failed.'}</p>
          ) : (
            <>
              <div
                className="mt-1.5 h-0.5 w-full overflow-hidden rounded-full bg-border"
                role="progressbar"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Uploading ${upload.filename}`}
              >
                <div
                  className="h-full bg-accent transition-[width] duration-base ease-out"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="mt-1 font-mono text-meta text-muted">{percent}%</p>
            </>
          )}
        </div>

        <IconButton
          label={failed ? `Dismiss ${upload.filename}` : `Cancel upload of ${upload.filename}`}
          onClick={() => {
            if (!failed) upload.abort();
            onDismiss();
          }}
        >
          <X size={16} aria-hidden />
        </IconButton>
      </div>
    </li>
  );
}
