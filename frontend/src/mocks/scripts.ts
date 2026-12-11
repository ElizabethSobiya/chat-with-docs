import type { ChatEvent, Citation } from '@/lib/api/types';
import { citations } from './fixtures';

/** Chunk a string into token-sized pieces, keeping `[n]` markers intact. */
function tokenize(text: string): string[] {
  return text.match(/\[\d+\]|\s*\S+/g) ?? [text];
}

/**
 * Build the event sequence for one answer, matching the backend's order:
 * every `token`, then a single `citations`, then `done`.
 */
function script(text: string, cited: Citation[], lowConfidence = false): ChatEvent[] {
  return [
    ...tokenize(text).map((piece): ChatEvent => ({ type: 'token', text: piece })),
    { type: 'citations', citations: cited },
    {
      type: 'done',
      trace_id: `trace_${Math.random().toString(36).slice(2, 10)}`,
      not_found: false,
      low_confidence: lowConfidence,
    },
  ];
}

const deposit = script(
  'The deposit is five weeks of rent, payable when the agreement is signed [1]. It has to be placed in a government-approved tenancy deposit scheme within thirty days, and you must be given the scheme reference in writing [1].\n\nAt the end of the tenancy it is returned within ten working days, minus any deductions that were agreed in writing or decided by the scheme adjudicator [2]. Deductions are limited to unpaid rent, damage beyond fair wear and tear, and the cost of clearing anything left behind [2].',
  [citations.deposit_amount!, citations.deposit_return!],
);

const pets = script(
  'The agreement does not permit pets outright, but it does not ban them either: you need the landlord’s prior written consent, which cannot be unreasonably withheld.\n\nThe clause covers animals, birds, reptiles and fish, and allows the landlord to require professional flea treatment at the end of the tenancy if consent was given.',
  [],
  true,
);

const revenue = script(
  'Group revenue was £412.6m for the year ended 31 December 2023, up 8.4% from £380.6m [1]. Services drove the increase, growing 19.2% to a third of group revenue, while product revenue was flat at £272.3m [1].\n\nHeadcount rose over the same period to an average of 2,140 from 1,988, with staff costs of £148.2m — 35.9% of revenue [2].',
  [citations.revenue!, citations.headcount!],
);

const fallback = script(
  'The tenancy agreement sets out the deposit, the rent review mechanism, and the tenant’s obligations for repairs and animals [1]. Ask about any of those and the relevant clause can be quoted directly.',
  [citations.deposit_amount!],
);

const notFound: ChatEvent[] = [
  { type: 'citations', citations: [] },
  { type: 'done', trace_id: 'trace_not_found', not_found: true, low_confidence: false },
];

/**
 * Pick a scripted answer from the question, so each designed state is reachable
 * in the running app. Say "parking" for the no-answer state and "fail" for the
 * error state.
 */
export function scriptFor(question: string): ChatEvent[] {
  const text = question.toLowerCase();
  if (text.includes('fail') || text.includes('error')) {
    return [
      {
        type: 'error',
        error: { code: 'internal_error', message: 'The retrieval service timed out.' },
      },
    ];
  }
  if (text.includes('parking') || text.includes('bicycle')) return notFound;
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
