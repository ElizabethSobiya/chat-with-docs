import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, Square } from 'lucide-react';
import { IconButton } from '@/components/primitives/IconButton';
import { cn } from '@/lib/utils/cn';

const MAX_ROWS_PX = 160;

export function Composer({
  onSubmit,
  onStop,
  isStreaming,
  disabled,
  disabledReason,
  scopeNote,
}: {
  onSubmit: (question: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  disabled: boolean;
  disabledReason?: string;
  scopeNote: string;
}) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Grow with the content, up to a ceiling, then scroll.
  useLayoutEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, MAX_ROWS_PX)}px`;
  }, [value]);

  const canSend = value.trim().length > 0 && !disabled && !isStreaming;

  function send() {
    if (!canSend) return;
    onSubmit(value.trim());
    setValue('');
  }

  return (
    <div className="shrink-0 border-t border-border bg-paper px-6 py-4">
      <div className="mx-auto max-w-reading">
        <div
          className={cn(
            'flex items-end gap-2 rounded-md border bg-panel px-3 py-2',
            'transition-colors duration-fast ease-out',
            'focus-within:border-accent',
            disabled ? 'border-border' : 'border-border-field',
          )}
        >
          <label htmlFor="question" className="sr-only">
            Ask a question about your documents
          </label>
          <textarea
            id="question"
            ref={textareaRef}
            rows={1}
            value={value}
            disabled={disabled}
            placeholder={disabled ? (disabledReason ?? '') : 'Ask a question'}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
            className={cn(
              'flex-1 resize-none bg-transparent py-1 text-base text-ink',
              'placeholder:text-muted focus:outline-none disabled:cursor-not-allowed',
            )}
          />

          {isStreaming ? (
            <IconButton
              label="Stop generating"
              onClick={onStop}
              className="text-accent hover:bg-accent-tint hover:text-accent"
            >
              <Square size={14} strokeWidth={2.5} aria-hidden />
            </IconButton>
          ) : (
            <IconButton
              label="Ask"
              onClick={send}
              disabled={!canSend}
              className={cn(
                canSend && 'bg-accent text-accent-on hover:bg-accent-hover hover:text-accent-on',
              )}
            >
              <ArrowUp size={16} aria-hidden />
            </IconButton>
          )}
        </div>

        <p className="mt-2 flex items-center justify-between text-sm text-muted">
          <span>{disabled ? (disabledReason ?? '') : scopeNote}</span>
          <span className="font-mono text-meta">
            {isStreaming ? 'Streaming' : 'Enter to ask · Shift+Enter for a new line'}
          </span>
        </p>
      </div>
    </div>
  );
}
