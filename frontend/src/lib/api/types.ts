/*
 * The API contract, matching backend/app/api/schemas.py.
 *
 * Field names are snake_case because they come off the wire that way; we do not
 * remap them, so a change in the backend schema shows up here as a type error
 * rather than as a silently undefined field.
 */

export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed';

export type ContentType = 'text' | 'ocr' | 'image_caption' | 'table';

/** Named `Doc` rather than `Document` to stay clear of the DOM global. */
export interface Doc {
  id: string;
  filename: string;
  status: DocumentStatus;
  /** Null until the document has been parsed. */
  page_count: number | null;
  /** Images found anywhere in the document. */
  image_count: number;
  /** Pages with no extractable text — the UI reports these to the reader. */
  image_only_page_count: number;
  byte_size: number;
  /** Set when status is 'failed'. */
  error: string | null;
  created_at: string;
}

/** A numbered source backing a claim in the answer. */
export interface Citation {
  /** 1-based; this is the number rendered in the chip. */
  n: number;
  document_id: string;
  filename: string;
  page: number;
  /** First 600 characters of the chunk the claim came from. */
  snippet: string;
  content_type: ContentType;
}

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  question: string;
  /** Must be non-empty: the backend rejects an unscoped question. */
  document_ids: string[];
  history: HistoryTurn[];
}

export type TurnState = 'streaming' | 'complete' | 'no_answer' | 'error';

/** One exchange, assembled client-side from the SSE stream. */
export interface Turn {
  id: string;
  question: string;
  answer: string;
  citations: Citation[];
  state: TurnState;
  /** True when no citation survived validation. */
  low_confidence: boolean;
  errorMessage: string | null;
  /** The backend trace id, for correlating with server logs. */
  traceId: string | null;
  askedAt: string;
  documentIds: string[];
}

/** Server-sent events over the lifetime of one answer. */
export type ChatEvent =
  | { type: 'token'; text: string }
  | { type: 'citations'; citations: Citation[] }
  | { type: 'done'; trace_id: string; not_found: boolean; low_confidence: boolean }
  | { type: 'error'; error: { code: string; message: string } };

/** Every error from the API arrives in this shape. */
export interface ApiErrorBody {
  error: { code: string; message: string };
}
