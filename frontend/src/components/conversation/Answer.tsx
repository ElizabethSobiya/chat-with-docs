import { Fragment } from 'react';
import type { ReactNode } from 'react';
import type { Citation, Passage } from '@/lib/api/types';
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
  passages,
  activePassageId,
  onCitationClick,
  trailing,
}: {
  text: string;
  citations: Citation[];
  passages: Passage[];
  activePassageId: string | null;
  onCitationClick: (passageId: string) => void;
  /** Rendered inline at the end of the last paragraph — the streaming caret. */
  trailing?: ReactNode;
}) {
  const paragraphs = text.split(/\n{2,}/);

  return (
    <div className="font-serif text-answer text-ink">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className={index > 0 ? 'mt-4' : undefined}>
          {renderParagraph(paragraph, citations, passages, activePassageId, onCitationClick)}
          {index === paragraphs.length - 1 && trailing}
        </p>
      ))}
    </div>
  );
}

function renderParagraph(
  paragraph: string,
  citations: Citation[],
  passages: Passage[],
  activePassageId: string | null,
  onCitationClick: (passageId: string) => void,
) {
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  MARKER.lastIndex = 0;
  while ((match = MARKER.exec(paragraph)) !== null) {
    const [literal, digits] = match;
    const marker = Number(digits);
    const citation = citations.find((candidate) => candidate.marker === marker);
    const passage = citation
      ? passages.find((candidate) => candidate.id === citation.passageId)
      : undefined;

    if (match.index > cursor) nodes.push(paragraph.slice(cursor, match.index));

    if (citation && passage) {
      nodes.push(
        <CitationChip
          key={`${marker}-${match.index}`}
          marker={marker}
          filename={passage.filename}
          page={passage.page}
          active={activePassageId === passage.id}
          onClick={() => onCitationClick(passage.id)}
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
