import { HttpResponse, delay, http } from 'msw';
import type { AskRequest, Doc } from '@/lib/api/types';
import { documents as seedDocuments, findPassage } from './fixtures';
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
const frame = (payload: unknown) => encoder.encode(`data: ${JSON.stringify(payload)}\n\n`);

export const handlers = [
  http.get('/api/documents', async () => {
    await delay(300);
    return HttpResponse.json(docs);
  }),

  http.post('/api/documents', async ({ request }) => {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return HttpResponse.json({ message: 'No file was attached.' }, { status: 400 });
    }

    await delay(600);

    const created: Doc = {
      id: `doc_${Math.random().toString(36).slice(2, 9)}`,
      filename: file.name,
      pageCount: null,
      status: 'indexing',
      imageOnlyPageCount: 0,
      failureReason: null,
      byteSize: file.size,
      uploadedAt: new Date().toISOString(),
    };
    docs = [created, ...docs];

    // Finish indexing a few seconds later, so the polling path is exercised.
    setTimeout(() => {
      docs = docs.map((doc) =>
        doc.id === created.id
          ? { ...doc, status: 'ready', pageCount: 12, imageOnlyPageCount: 0 }
          : doc,
      );
    }, 6000);

    return HttpResponse.json(created, { status: 201 });
  }),

  http.delete('/api/documents/:id', async ({ params }) => {
    await delay(200);
    docs = docs.filter((doc) => doc.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get('/api/passages/:id', async ({ params }) => {
    await delay(250);
    const passage = findPassage(String(params.id));
    if (!passage) return HttpResponse.json({ message: 'Not found.' }, { status: 404 });
    return HttpResponse.json(passage);
  }),

  http.post('/api/ask', async ({ request }) => {
    const body = (await request.json()) as AskRequest;
    const events = scriptFor(body.question);

    const stream = new ReadableStream({
      async start(controller) {
        // A beat before the first token, so the pending state is visible.
        await delay(500);
        for (const event of events) {
          controller.enqueue(frame(event));
          await delay(event.type === 'delta' ? 22 : 90);
        }
        controller.close();
      },
    });

    return new HttpResponse(stream, {
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
    });
  }),
];
