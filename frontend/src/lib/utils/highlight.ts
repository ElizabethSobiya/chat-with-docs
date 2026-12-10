export interface TextSegment {
  text: string;
  matched: boolean;
}

/**
 * Split a passage around the sentence that matched, so the source panel can
 * highlight it. Falls back to a case-insensitive search, and returns the
 * passage untouched when the sentence is absent — never a partial guess.
 */
export function splitOnMatch(text: string, matchedSentence: string | null): TextSegment[] {
  const needle = matchedSentence?.trim();
  if (!needle) return [{ text, matched: false }];

  let start = text.indexOf(needle);
  let length = needle.length;

  if (start === -1) {
    start = text.toLowerCase().indexOf(needle.toLowerCase());
    if (start === -1) return [{ text, matched: false }];
    length = needle.length;
  }

  const segments: TextSegment[] = [];
  if (start > 0) segments.push({ text: text.slice(0, start), matched: false });
  segments.push({ text: text.slice(start, start + length), matched: true });
  if (start + length < text.length) {
    segments.push({ text: text.slice(start + length), matched: false });
  }
  return segments;
}
