import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/mocks/server';
import { useConversationStore } from './conversation';

/** An SSE body that stops mid-answer, as a dropped connection would. */
function truncatedStream(frames: string[]) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const frame of frames) controller.enqueue(encoder.encode(frame));
      controller.close(); // no `done`, no `error`
    },
  });
}

function respondWith(frames: string[]) {
  server.use(
    http.post(
      '/api/chat',
      () =>
        new HttpResponse(truncatedStream(frames), {
          headers: { 'Content-Type': 'text/event-stream' },
        }),
    ),
  );
}

beforeEach(() => useConversationStore.setState({ turns: [], controller: null }));

describe('a stream that ends without a terminal event', () => {
  it('is an error, not a complete answer, when text arrived', async () => {
    respondWith(['event: token\ndata: {"text":"Partial ans"}\n\n']);

    await useConversationStore.getState().ask('anything', ['doc_1']);

    const turn = useConversationStore.getState().turns[0]!;
    // A dropped connection must never look like a finished answer.
    expect(turn.state).toBe('error');
    expect(turn.errorMessage).toMatch(/connection dropped/i);
    expect(turn.answer).toBe('Partial ans');
  });

  it('is an error, not a refusal, when nothing arrived', async () => {
    respondWith([]);

    await useConversationStore.getState().ask('anything', ['doc_1']);

    const turn = useConversationStore.getState().turns[0]!;
    // "No answer in the documents" is a claim about the documents, not the network.
    expect(turn.state).not.toBe('no_answer');
    expect(turn.state).toBe('error');
  });

  it('still honours a real done event', async () => {
    respondWith([
      'event: token\ndata: {"text":"Full answer"}\n\n',
      'event: citations\ndata: {"citations":[]}\n\n',
      'event: done\ndata: {"trace_id":"t1","not_found":false,"low_confidence":true}\n\n',
    ]);

    await useConversationStore.getState().ask('anything', ['doc_1']);

    const turn = useConversationStore.getState().turns[0]!;
    expect(turn.state).toBe('complete');
    expect(turn.traceId).toBe('t1');
    expect(turn.low_confidence).toBe(true);
  });

  it('keeps a genuine not_found as a refusal', async () => {
    respondWith([
      'event: citations\ndata: {"citations":[]}\n\n',
      'event: done\ndata: {"trace_id":"t2","not_found":true,"low_confidence":false}\n\n',
    ]);

    await useConversationStore.getState().ask('anything', ['doc_1']);

    expect(useConversationStore.getState().turns[0]!.state).toBe('no_answer');
  });
});
