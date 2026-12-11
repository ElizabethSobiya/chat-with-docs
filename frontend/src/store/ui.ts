import { create } from 'zustand';

export type ThemeChoice = 'system' | 'light' | 'dark';

/** What the source panel is currently showing. */
export interface SourceTarget {
  /** The citation number within its turn. */
  n: number;
  /** The turn whose citation was clicked, so we can keep the chip marked active. */
  turnId: string;
}

interface UiState {
  theme: ThemeChoice;
  setTheme: (theme: ThemeChoice) => void;

  /** Documents the next question is scoped to. Empty means every ready document. */
  selectedDocumentIds: string[];
  toggleDocument: (id: string) => void;
  clearSelection: () => void;
  dropMissingSelections: (existingIds: string[]) => void;

  source: SourceTarget | null;
  openSource: (target: SourceTarget) => void;
  closeSource: () => void;
}

const THEME_KEY = 'doc-system:theme';

function readStoredTheme(): ThemeChoice {
  if (typeof localStorage === 'undefined') return 'system';
  const stored = localStorage.getItem(THEME_KEY);
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
}

/** `system` leaves the attribute off so the tokens' media query decides. */
export function applyTheme(theme: ThemeChoice): void {
  const root = document.documentElement;
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
}

export const useUiStore = create<UiState>((set) => ({
  theme: readStoredTheme(),
  setTheme: (theme) => {
    applyTheme(theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Private browsing; the choice simply does not persist.
    }
    set({ theme });
  },

  selectedDocumentIds: [],
  toggleDocument: (id) =>
    set((state) => ({
      selectedDocumentIds: state.selectedDocumentIds.includes(id)
        ? state.selectedDocumentIds.filter((existing) => existing !== id)
        : [...state.selectedDocumentIds, id],
    })),
  clearSelection: () => set({ selectedDocumentIds: [] }),
  dropMissingSelections: (existingIds) =>
    set((state) => {
      const kept = state.selectedDocumentIds.filter((id) => existingIds.includes(id));
      return kept.length === state.selectedDocumentIds.length
        ? state
        : { selectedDocumentIds: kept };
    }),

  source: null,
  openSource: (target) => set({ source: target }),
  closeSource: () => set({ source: null }),
}));

export const initTheme = (): void => applyTheme(readStoredTheme());
