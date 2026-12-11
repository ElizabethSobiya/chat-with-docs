import { HttpResponse, delay, http } from 'msw';
import type { ChatEvent, ChatRequest, Doc } from '@/lib/api/types';
import { documents as seedDocuments } from './fixtures';
import { scriptFor } from './scripts';

/** Mutable copy so uploads and deletes behave like a real session. */
let docs: Doc[] = seedDocuments.map((doc) => ({ ...doc }));

export function resetMockState(): void {
  docs = seedDocuments.map((doc) => ({ ...doc }));
}

/** Seed with an explicit set — used by tests to stage one state at a time. */
export function setMockDocuments(next: Doc[]): void {
  docs = next.map((doc) => ({ ...doc }));
}

const encoder = new TextEncoder();

/** The backend sends `event: <name>` then a JSON `data:` line. */
function frame(event: ChatEvent): Uint8Array {
  const { type, ...payload } = event;
  return encoder.encode(`event: ${type}\ndata: ${JSON.stringify(payload, null, 0)}\n\n`);
}

function errorBody(code: string, message: string) {
  return { error: { code, message } };
}

export const handlers = [
  http.get('/api/documents', async () => {
    await delay(300);
    return HttpResponse.json(docs);
  }),

  http.post('/api/documents', async ({ request }) => {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return HttpResponse.json(errorBody('validation_error', 'No file was attached.'), {
        status: 422,
      });
    }

    await delay(600);

    const created: Doc = {
      id: `doc_${Math.random().toString(36).slice(2, 9)}`,
      filename: file.name,
      status: 'pending',
      page_count: null,
      image_count: 0,
      image_only_page_count: 0,
      byte_size: file.size,
      error: null,
      created_at: new Date().toISOString(),
    };
    docs = [created, ...docs];

    // Walk through the real lifecycle so the polling path is exercised.
    setTimeout(() => {
      docs = docs.map((doc) => (doc.id === created.id ? { ...doc, status: 'processing' } : doc));
    }, 1500);
    setTimeout(() => {
      docs = docs.map((doc) =>
        doc.id === created.id ? { ...doc, status: 'ready', page_count: 12 } : doc,
      );
    }, 6000);

    return HttpResponse.json(created, { status: 202 });
  }),

  http.get('/api/documents/:id', ({ params }) => {
    const doc = docs.find((candidate) => candidate.id === params.id);
    if (!doc) {
      return HttpResponse.json(errorBody('not_found', 'No document with that id.'), {
        status: 404,
      });
    }
    return HttpResponse.json(doc);
  }),

  http.delete('/api/documents/:id', async ({ params }) => {
    await delay(200);
    docs = docs.filter((doc) => doc.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),

  http.post('/api/chat', async ({ request }) => {
    const body = (await request.json()) as ChatRequest;

    if (body.document_ids.length === 0) {
      return HttpResponse.json(errorBody('validation_error', 'document_ids: cannot be empty'), {
        status: 422,
      });
    }

    const events = scriptFor(body.question);

    const stream = new ReadableStream({
      async start(controller) {
        // A beat before the first token, so the pending state is visible.
        await delay(500);
        for (const event of events) {
          controller.enqueue(frame(event));
          await delay(event.type === 'token' ? 22 : 90);
        }
        controller.close();
      },
    });

    return new HttpResponse(stream, {
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
    });
  }),
];
