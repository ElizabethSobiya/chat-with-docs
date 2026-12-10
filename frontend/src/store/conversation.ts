import { create } from 'zustand';
import { ApiError, ask as askApi } from '@/lib/api/client';
import type { Turn } from '@/lib/api/types';
import { makeId } from '@/lib/utils/id';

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

function patchTurn(turns: Turn[], id: string, patch: Partial<Turn>): Turn[] {
  return turns.map((turn) => (turn.id === id ? { ...turn, ...patch } : turn));
}

export const useConversationStore = create<ConversationState>((set, get) => ({
  turns: [],
  controller: null,

  ask: async (question, documentIds) => {
    get().stop();

    const id = makeId('turn');
    const pending: Turn = {
      id,
      question: question.trim(),
      answer: '',
      citations: [],
      passages: [],
      confidence: 'high',
      state: 'streaming',
      errorMessage: null,
      askedAt: new Date().toISOString(),
      documentIds,
    };
    const controller = new AbortController();
    set((state) => ({ turns: [...state.turns, pending], controller }));

    try {
      for await (const event of askApi(
        { question: pending.question, documentIds },
        controller.signal,
      )) {
        switch (event.type) {
          case 'delta':
            set((state) => ({
              turns: state.turns.map((turn) =>
                turn.id === id ? { ...turn, answer: turn.answer + event.text } : turn,
              ),
            }));
            break;
          case 'citation':
            set((state) => ({
              turns: state.turns.map((turn) => {
                if (turn.id !== id) return turn;
                if (turn.citations.some((c) => c.marker === event.citation.marker)) return turn;
                return {
                  ...turn,
                  citations: [...turn.citations, event.citation],
                  passages: turn.passages.some((p) => p.id === event.passage.id)
                    ? turn.passages
                    : [...turn.passages, event.passage],
                };
              }),
            }));
            break;
          case 'confidence':
            set((state) => ({
              turns: patchTurn(state.turns, id, { confidence: event.confidence }),
            }));
            break;
          case 'no_answer':
            set((state) => ({ turns: patchTurn(state.turns, id, { state: 'no_answer' }) }));
            break;
          case 'error':
            set((state) => ({
              turns: patchTurn(state.turns, id, { state: 'error', errorMessage: event.message }),
            }));
            break;
          case 'done':
            set((state) => ({
              turns: state.turns.map((turn) =>
                turn.id === id && turn.state === 'streaming'
                  ? { ...turn, state: 'complete' }
                  : turn,
              ),
            }));
            break;
        }
      }

      // Stream ended without an explicit terminator.
      set((state) => ({
        turns: state.turns.map((turn) =>
          turn.id === id && turn.state === 'streaming'
            ? turn.answer
              ? { ...turn, state: 'complete' }
              : { ...turn, state: 'no_answer' }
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
          turns: patchTurn(state.turns, id, {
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
