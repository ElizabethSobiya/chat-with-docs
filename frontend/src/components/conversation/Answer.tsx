import { Fragment } from 'react';
import type { ReactNode } from 'react';
import type { Citation } from '@/lib/api/types';
import { CitationChip } from './CitationChip';

const MARKER = /\[(\d+)\]/g;

/**
 * The answer body: serif, 16px/1.65, with `[n]` markers in the text swapped for
 * citation chips. A marker with no matching citation is left as literal text —
 * mid-stream the chip often arrives a beat after the bracket, and dropping it
 * would make the sentence lie.
 */
export function Answer({
  text,
  citations,
  activeCitation,
  onCitationClick,
  trailing,
}: {
  text: string;
  citations: Citation[];
  /** The `n` of the citation currently open in the source panel. */
  activeCitation: number | null;
  onCitationClick: (n: number) => void;
  /** Rendered inline at the end of the last paragraph — the streaming caret. */
  trailing?: ReactNode;
}) {
  const paragraphs = text.split(/\n{2,}/);

  return (
    <div className="font-serif text-answer text-ink">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className={index > 0 ? 'mt-4' : undefined}>
          {renderParagraph(paragraph, citations, activeCitation, onCitationClick)}
          {index === paragraphs.length - 1 && trailing}
        </p>
      ))}
    </div>
  );
}

function renderParagraph(
  paragraph: string,
  citations: Citation[],
  activeCitation: number | null,
  onCitationClick: (n: number) => void,
) {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  MARKER.lastIndex = 0;
  while ((match = MARKER.exec(paragraph)) !== null) {
    const [literal, digits] = match;
    const n = Number(digits);
    const citation = citations.find((candidate) => candidate.n === n);

    if (match.index > cursor) nodes.push(paragraph.slice(cursor, match.index));

    if (citation) {
      nodes.push(
        <CitationChip
          key={`${n}-${match.index}`}
          n={citation.n}
          filename={citation.filename}
          page={citation.page}
          active={activeCitation === citation.n}
          onClick={() => onCitationClick(citation.n)}
        />,
      );
    } else {
      nodes.push(literal);
    }
    cursor = match.index + literal.length;
  }

  if (cursor < paragraph.length) nodes.push(paragraph.slice(cursor));
  return nodes.map((node, index) => <Fragment key={index}>{node}</Fragment>);
}
