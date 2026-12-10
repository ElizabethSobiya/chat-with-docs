import type { AskEvent, AskRequest, Doc, Passage } from './types';

const BASE = '/api';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Plain, specific messages — these reach the user verbatim. */
function messageForStatus(status: number): string {
  if (status === 404) return 'Not found.';
  if (status === 413) return 'That file is too large to index.';
  if (status === 415) return 'That file type cannot be indexed.';
  if (status >= 500) return 'The server could not complete the request.';
  return 'The request was rejected.';
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...init?.headers },
    });
  } catch {
    throw new ApiError('Could not reach the server.', 0);
  }

  if (!res.ok) {
    const detail = await res
      .json()
      .then((body: unknown) =>
        body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
          ? body.message
          : null,
      )
      .catch(() => null);
    throw new ApiError(detail ?? messageForStatus(res.status), res.status);
  }

  // 204 and other empty responses have no body to parse.
  if (res.status === 204 || res.headers.get('Content-Length') === '0') {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export function listDocuments(): Promise<Doc[]> {
  return http<Doc[]>('/documents');
}

export function getPassage(passageId: string): Promise<Passage> {
  return http<Passage>(`/passages/${encodeURIComponent(passageId)}`);
}

export function deleteDocument(documentId: string): Promise<void> {
  return http<void>(`/documents/${encodeURIComponent(documentId)}`, { method: 'DELETE' });
}

/**
 * Upload one file. XHR rather than fetch because fetch cannot report upload
 * progress, and progress is shown inline in the document list.
 */
export function uploadDocument(
  file: File,
  opts: { onProgress?: (fraction: number) => void; signal?: AbortSignal } = {},
): Promise<Doc> {
  return new Promise((resolve, reject) => {
    const body = new FormData();
    body.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/documents`);
    xhr.responseType = 'json';

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && opts.onProgress) opts.onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        opts.onProgress?.(1);
        resolve(xhr.response as Doc);
      } else {
        const detail =
          xhr.response && typeof xhr.response === 'object' && 'message' in xhr.response
            ? String((xhr.response as { message: unknown }).message)
            : null;
        reject(new ApiError(detail ?? messageForStatus(xhr.status), xhr.status));
      }
    };
    xhr.onerror = () => reject(new ApiError('Could not reach the server.', 0));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));

    opts.signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}

/** Narrow a parsed SSE payload to an AskEvent without trusting the wire. */
function toAskEvent(raw: unknown): AskEvent | null {
  if (!raw || typeof raw !== 'object' || !('type' in raw)) return null;
  switch (raw.type) {
    case 'delta':
    case 'citation':
    case 'confidence':
    case 'no_answer':
    case 'done':
    case 'error':
      return raw as AskEvent;
    default:
      return null;
  }
}

/**
 * Ask a question and yield events as they arrive.
 *
 * Expects `text/event-stream` with one JSON object per `data:` line. Returns an
 * async generator so the caller owns the loop and can stop reading at will.
 */
export async function* ask(
  request: AskRequest,
  signal?: AbortSignal,
): AsyncGenerator<AskEvent, void, undefined> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify(request),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    throw new ApiError('Could not reach the server.', 0);
  }

  if (!res.ok) throw new ApiError(messageForStatus(res.status), res.status);
  if (!res.body) throw new ApiError('The server sent an empty response.', 0);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;

      // SSE frames are separated by a blank line.
      let split: number;
      while ((split = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, split);
        buffer = buffer.slice(split + 2);

        const data = frame
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim())
          .join('');
        if (!data) continue;

        let parsed: unknown;
        try {
          parsed = JSON.parse(data);
        } catch {
          continue; // Skip a malformed frame rather than killing the stream.
        }

        const event = toAskEvent(parsed);
        if (!event) continue;
        yield event;
        if (event.type === 'done' || event.type === 'error') return;
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}
