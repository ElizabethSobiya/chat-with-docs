import { useCallback, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

const ACCEPT = '.pdf,.txt,.md,.docx';

/**
 * A quiet dashed zone that is also a button: click or keyboard activates the
 * file picker, drag-and-drop works the same way. Progress is not shown here —
 * each file gets its own row in the list below.
 */
export function DropZone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  // Drag events fire for every child; count them so leaving a child is not a leave.
  const depth = useRef(0);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      depth.current = 0;
      setIsDragging(false);
      const files = Array.from(event.dataTransfer.files);
      if (files.length > 0) onFiles(files);
    },
    [onFiles],
  );

  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault();
          depth.current += 1;
          setIsDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => {
          depth.current -= 1;
          if (depth.current <= 0) setIsDragging(false);
        }}
        onDrop={handleDrop}
        className={cn(
          'flex w-full items-center justify-center gap-2 rounded-md border border-dashed px-3 py-4',
          'text-sm transition-colors duration-fast ease-out',
          isDragging
            ? 'border-accent bg-accent-tint text-accent'
            : 'border-border-strong text-secondary hover:border-border-field hover:text-ink',
        )}
      >
        <Plus size={16} aria-hidden />
        {isDragging ? 'Drop to add' : 'Add documents'}
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) onFiles(files);
          event.target.value = '';
        }}
      />
    </>
  );
}
