import { useEffect, useState } from 'react';

/** Subscribes to a media query. Used to mount either the column or the sheet. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia(query).matches,
  );

  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(list.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

/** Matches the `lg` breakpoint, where the three-column layout takes over. */
export const DESKTOP_QUERY = '(min-width: 1024px)';
