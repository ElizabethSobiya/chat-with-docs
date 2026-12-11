import type { ApiErrorBody, ChatEvent, ChatRequest, Doc } from './types';

const BASE = '/api';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The API always returns `{error: {code, message}}`, so prefer its wording. */
async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
  return new ApiError(
    body?.error?.message ?? 'The request was rejected.',
    response.status,
    body?.error?.code ?? 'http_error',
  );
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...init?.headers },
    });
  } catch {
    throw new ApiError('Could not reach the server.', 0, 'network_error');
  }

  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export function listDocuments(): Promise<Doc[]> {
  return http<Doc[]>('/documents');
}

export function getDocument(documentId: string): Promise<Doc> {
  return http<Doc>(`/documents/${encodeURIComponent(documentId)}`);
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

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && opts.onProgress) {
        opts.onProgress(event.loaded / event.total);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        opts.onProgress?.(1);
        resolve(xhr.response as Doc);
        return;
      }
      const body = xhr.response as ApiErrorBody | null;
      reject(
        new ApiError(
          body?.error?.message ?? 'The upload failed.',
          xhr.status,
          body?.error?.code ?? 'http_error',
        ),
      );
    };
    xhr.onerror = () => reject(new ApiError('Could not reach the server.', 0, 'network_error'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));

    opts.signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}

/** Narrow a parsed SSE frame to a ChatEvent without trusting the wire. */
function toChatEvent(name: string, payload: unknown): ChatEvent | null {
  if (!payload || typeof payload !== 'object') return null;
  switch (name) {
    case 'token':
    case 'citations':
    case 'done':
    case 'error':
      return { type: name, ...payload } as ChatEvent;
    default:
      return null;
  }
}

/**
 * Ask a question and yield events as they arrive.
 *
 * The backend sends `event: <name>` followed by a JSON `data:` line, so the
 * event name carries the type and the payload carries the rest.
 */
export async function* chat(
  request: ChatRequest,
  signal?: AbortSignal,
): AsyncGenerator<ChatEvent, void, undefined> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify(request),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    throw new ApiError('Could not reach the server.', 0, 'network_error');
  }

  if (!res.ok) throw await toApiError(res);
  if (!res.body) throw new ApiError('The server sent an empty response.', 0, 'empty_response');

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

        let name = 'message';
        const dataLines: string[] = [];
        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) name = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (dataLines.length === 0) continue;

        let parsed: unknown;
        try {
          parsed = JSON.parse(dataLines.join(''));
        } catch {
          continue; // Skip a malformed frame rather than killing the stream.
        }

        const event = toChatEvent(name, parsed);
        if (!event) continue;
        yield event;
        if (event.type === 'done' || event.type === 'error') return;
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}
