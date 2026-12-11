import { create } from 'zustand';
import { ApiError, chat } from '@/lib/api/client';
import type { HistoryTurn, Turn } from '@/lib/api/types';
import { makeId } from '@/lib/utils/id';

/** The backend caps history at 3 turns; send no more than it will read. */
const MAX_HISTORY_TURNS = 3;

interface ConversationState {
  turns: Turn[];
  /** Controller for the turn currently streaming, if any. */
  controller: AbortController | null;
  ask: (question: string, documentIds: string[]) => Promise<void>;
  /** Stop a stream in progress; whatever arrived so far is kept. */
  stop: () => void;
  retry: (turnId: string) => Promise<void>;
  reset: () => void;
}

function patch(turns: Turn[], id: string, changes: Partial<Turn>): Turn[] {
  return turns.map((turn) => (turn.id === id ? { ...turn, ...changes } : turn));
}

/** The last few complete exchanges, oldest first. */
function historyFrom(turns: Turn[]): HistoryTurn[] {
  return turns
    .filter((turn) => turn.state === 'complete')
    .slice(-MAX_HISTORY_TURNS)
    .flatMap((turn): HistoryTurn[] => [
      { role: 'user', content: turn.question },
      { role: 'assistant', content: turn.answer },
    ]);
}

export const useConversationStore = create<ConversationState>((set, get) => ({
  turns: [],
  controller: null,

  ask: async (question, documentIds) => {
    get().stop();

    const id = makeId('turn');
    const history = historyFrom(get().turns);
    const pending: Turn = {
      id,
      question: question.trim(),
      answer: '',
      citations: [],
      state: 'streaming',
      low_confidence: false,
      errorMessage: null,
      traceId: null,
      askedAt: new Date().toISOString(),
      documentIds,
    };
    const controller = new AbortController();
    set((state) => ({ turns: [...state.turns, pending], controller }));

    try {
      const stream = chat(
        { question: pending.question, document_ids: documentIds, history },
        controller.signal,
      );

      for await (const event of stream) {
        switch (event.type) {
          case 'token':
            set((state) => ({
              turns: state.turns.map((turn) =>
                turn.id === id ? { ...turn, answer: turn.answer + event.text } : turn,
              ),
            }));
            break;
          case 'citations':
            set((state) => ({ turns: patch(state.turns, id, { citations: event.citations }) }));
            break;
          case 'done':
            set((state) => ({
              turns: patch(state.turns, id, {
                state: event.not_found ? 'no_answer' : 'complete',
                low_confidence: event.low_confidence,
                traceId: event.trace_id,
              }),
            }));
            break;
          case 'error':
            set((state) => ({
              turns: patch(state.turns, id, {
                state: 'error',
                errorMessage: event.error.message,
              }),
            }));
            break;
        }
      }

      // The server always terminates with `done` or `error`. Reaching here means
      // the connection dropped mid-answer. Partial text is not a complete answer
      // and an empty response is not a refusal, so both are failures the user can
      // retry — anything else would present a network fault as a real result.
      set((state) => ({
        turns: state.turns.map((turn) =>
          turn.id === id && turn.state === 'streaming'
            ? {
                ...turn,
                state: 'error',
                errorMessage: 'The connection dropped before the answer finished.',
              }
            : turn,
        ),
      }));
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        set((state) => ({
          turns: state.turns.map((turn) =>
            turn.id === id && turn.state === 'streaming' ? { ...turn, state: 'complete' } : turn,
          ),
        }));
      } else {
        set((state) => ({
          turns: patch(state.turns, id, {
            state: 'error',
            errorMessage:
              error instanceof ApiError ? error.message : 'The answer could not be generated.',
          }),
        }));
      }
    } finally {
      set((state) => (state.controller === controller ? { controller: null } : state));
    }
  },

  stop: () => {
    const { controller } = get();
    if (!controller) return;
    controller.abort();
    set({ controller: null });
  },

  retry: async (turnId) => {
    const turn = get().turns.find((candidate) => candidate.id === turnId);
    if (!turn) return;
    set((state) => ({ turns: state.turns.filter((candidate) => candidate.id !== turnId) }));
    await get().ask(turn.question, turn.documentIds);
  },

  reset: () => {
    get().stop();
    set({ turns: [] });
  },
}));
