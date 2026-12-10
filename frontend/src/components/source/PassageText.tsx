import type { Passage } from '@/lib/api/types';
import { splitOnMatch } from '@/lib/utils/highlight';

/** The cited passage in serif, with the matched sentence in a pale accent tint. */
export function PassageText({ passage }: { passage: Passage }) {
  const segments = splitOnMatch(passage.text, passage.matchedSentence);

  return (
    <p className="font-serif text-answer text-ink">
      {segments.map((segment, index) =>
        segment.matched ? (
          <mark key={index} className="passage-mark">
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </p>
  );
}
