import type { AskEvent } from '@/lib/api/types';
import { findPassage } from './fixtures';

/** Build the event sequence for one answer: deltas interleaved with citations. */
function script(
  chunks: string[],
  citations: { marker: number; passageId: string }[],
  confidence: 'high' | 'low' = 'high',
): AskEvent[] {
  const events: AskEvent[] = [];
  const pending = new Map(citations.map((citation) => [citation.marker, citation.passageId]));

  for (const chunk of chunks) {
    events.push({ type: 'delta', text: chunk });
    // Send a citation right after the chunk that introduced its marker.
    for (const [marker, passageId] of pending) {
      if (!chunk.includes(`[${marker}]`)) continue;
      const passage = findPassage(passageId);
      if (passage) events.push({ type: 'citation', citation: { marker, passageId }, passage });
      pending.delete(marker);
    }
  }

  events.push({ type: 'confidence', confidence });
  events.push({ type: 'done' });
  return events;
}

/** Chunk a string into token-sized pieces, keeping markers intact. */
function tokenize(text: string): string[] {
  return text.match(/\[\d+\]|\s*\S+/g) ?? [text];
}

const deposit = script(
  tokenize(
    'The deposit is five weeks of rent, payable when the agreement is signed [1]. It has to be placed in a government-approved tenancy deposit scheme within thirty days, and you must be given the scheme reference in writing [1].\n\nAt the end of the tenancy it is returned within ten working days, minus any deductions that were agreed in writing or decided by the scheme adjudicator [2]. Deductions are limited to unpaid rent, damage beyond fair wear and tear, and the cost of clearing anything left behind [2].',
  ),
  [
    { marker: 1, passageId: 'psg_deposit_amount' },
    { marker: 2, passageId: 'psg_deposit_return' },
  ],
);

const pets = script(
  tokenize(
    'The agreement does not permit pets outright, but it does not ban them either: you need the landlord’s prior written consent, which cannot be unreasonably withheld [1].\n\nThe clause covers animals, birds, reptiles and fish, and allows the landlord to require professional flea treatment at the end of the tenancy if consent was given [1]. Nothing in the documents says how a request should be made or how long a decision takes.',
  ),
  [{ marker: 1, passageId: 'psg_pets' }],
  'low',
);

const revenue = script(
  tokenize(
    'Group revenue was £412.6m for the year ended 31 December 2023, up 8.4% from £380.6m [1]. Services drove the increase, growing 19.2% to a third of group revenue, while product revenue was flat at £272.3m [1].\n\nHeadcount rose over the same period to an average of 2,140 from 1,988, with staff costs of £148.2m — 35.9% of revenue [2].',
  ),
  [
    { marker: 1, passageId: 'psg_revenue' },
    { marker: 2, passageId: 'psg_headcount' },
  ],
);

const fallback = script(
  tokenize(
    'The tenancy agreement sets out the deposit, the rent review mechanism, and the tenant’s obligations for repairs and animals [1]. Ask about any of those and the relevant clause can be quoted directly.',
  ),
  [{ marker: 1, passageId: 'psg_deposit_amount' }],
);

/**
 * Pick a scripted answer from the question, so each designed state is reachable
 * in the running app. Say "parking" for the no-answer state and "fail" for the
 * error state.
 */
export function scriptFor(question: string): AskEvent[] {
  const text = question.toLowerCase();
  if (text.includes('fail') || text.includes('error')) {
    return [{ type: 'error', message: 'The retrieval service timed out after 30 seconds.' }];
  }
  if (text.includes('parking') || text.includes('bicycle')) {
    return [{ type: 'no_answer' }];
  }
  if (text.includes('pet') || text.includes('dog') || text.includes('cat')) return pets;
  if (text.includes('deposit') || text.includes('bond')) return deposit;
  if (
    text.includes('revenue') ||
    text.includes('headcount') ||
    text.includes('staff') ||
    text.includes('growth')
  ) {
    return revenue;
  }
  return fallback;
}
