import { describe, expect, it } from 'vitest';
import { splitOnMatch } from './highlight';

describe('splitOnMatch', () => {
  it('leaves the passage whole when there is no matched sentence', () => {
    expect(splitOnMatch('One two three.', null)).toEqual([
      { text: 'One two three.', matched: false },
    ]);
  });

  it('splits around a matched sentence in the middle', () => {
    expect(splitOnMatch('Before. The match. After.', 'The match.')).toEqual([
      { text: 'Before. ', matched: false },
      { text: 'The match.', matched: true },
      { text: ' After.', matched: false },
    ]);
  });

  it('handles a match at the very start and the very end', () => {
    expect(splitOnMatch('Head then tail', 'Head')).toEqual([
      { text: 'Head', matched: true },
      { text: ' then tail', matched: false },
    ]);
    expect(splitOnMatch('Head then tail', 'tail')).toEqual([
      { text: 'Head then ', matched: false },
      { text: 'tail', matched: true },
    ]);
  });

  it('falls back to a case-insensitive match', () => {
    const segments = splitOnMatch('The Tenant shall pay.', 'the tenant shall pay.');
    expect(segments).toEqual([{ text: 'The Tenant shall pay.', matched: true }]);
  });

  it('highlights nothing rather than guessing when the sentence is absent', () => {
    expect(splitOnMatch('One two three.', 'not in here')).toEqual([
      { text: 'One two three.', matched: false },
    ]);
  });
});
