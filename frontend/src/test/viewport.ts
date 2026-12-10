import { DESKTOP_QUERY } from '@/lib/utils/useMediaQuery';

type Listener = (event: MediaQueryListEvent) => void;

let isDesktop = true;
const listeners = new Set<{ query: string; listener: Listener }>();

/** Drives the stubbed matchMedia so tests can pick a layout. */
export function setViewport(viewport: 'desktop' | 'mobile'): void {
  isDesktop = viewport === 'desktop';
  for (const { query, listener } of listeners) {
    listener({ matches: matchesQuery(query) } as MediaQueryListEvent);
  }
}

function matchesQuery(query: string): boolean {
  return query === DESKTOP_QUERY ? isDesktop : false;
}

export function installMatchMedia(): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      get matches() {
        return matchesQuery(query);
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: Listener) => listeners.add({ query, listener }),
      removeEventListener: (_type: string, listener: Listener) => {
        for (const entry of listeners) {
          if (entry.listener === listener) listeners.delete(entry);
        }
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

export function resetViewport(): void {
  isDesktop = true;
  listeners.clear();
}
