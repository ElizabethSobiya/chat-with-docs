/*
 * The API contract.
 *
 * PROVISIONAL: these shapes were written ahead of seeing the real service, so
 * they are the one place that needs reconciling once we have its spec. Nothing
 * outside src/lib/api imports anything else, and the components speak only in
 * these types — so adapting to the real contract means editing this file plus
 * the mapping in client.ts, and no component changes.
 */

export type DocumentStatus = 'indexing' | 'ready' | 'failed';

/** Named `Doc` rather than `Document` to stay clear of the DOM global. */
export interface Doc {
  id: string;
  filename: string;
  /** Null while indexing, before the page count is known. */
  pageCount: number | null;
  status: DocumentStatus;
  /**
   * Pages that yielded no extractable text — scans or photographs. Surfaced as
   * one line of muted text under the filename, never as a banner.
   */
  imageOnlyPageCount: number;
  /** Set when status is 'failed'. */
  failureReason: string | null;
  byteSize: number;
  uploadedAt: string;
}

/** A retrieved chunk of a document, as shown in the source panel. */
export interface Passage {
  id: string;
  documentId: string;
  filename: string;
  page: number;
  /** The passage as indexed. */
  text: string;
  /**
   * A verbatim substring of `text` — the sentence that actually matched. The
   * source panel highlights it in a pale accent tint. Null when the service
   * cannot narrow it down, in which case nothing is highlighted.
   */
  matchedSentence: string | null;
}

/** A numbered chip in the answer, pointing at a passage. */
export interface Citation {
  /** 1-based; this is the number rendered in the chip. */
  marker: number;
  passageId: string;
}

export type AnswerConfidence = 'high' | 'low';

export type TurnState =
  /** Tokens still arriving. */
  | 'streaming'
  /** Answered. */
  | 'complete'
  /** Nothing in the selected documents supports an answer. */
  | 'no_answer'
  /** The request itself failed. */
  | 'error';

export interface Turn {
  id: string;
  question: string;
  answer: string;
  citations: Citation[];
  /** Passages the citations resolve to, so the source panel needs no refetch. */
  passages: Passage[];
  confidence: AnswerConfidence;
  state: TurnState;
  errorMessage: string | null;
  askedAt: string;
  /** Documents the question was scoped to. */
  documentIds: string[];
}

export interface AskRequest {
  question: string;
  /** Empty means every ready document. */
  documentIds: string[];
}

/** Server-sent events over the lifetime of one answer. */
export type AskEvent =
  | { type: 'delta'; text: string }
  | { type: 'citation'; citation: Citation; passage: Passage }
  | { type: 'confidence'; confidence: AnswerConfidence }
  | { type: 'no_answer' }
  | { type: 'done' }
  | { type: 'error'; message: string };
