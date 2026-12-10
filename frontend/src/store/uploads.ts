import { create } from 'zustand';

/**
 * An upload in flight. Transient UI state, not server state — it exists only
 * between the drop and the document appearing in the list, and its progress is
 * shown inline on its own row.
 */
export interface Upload {
  /** Client-side id; the server id arrives with the created document. */
  id: string;
  filename: string;
  byteSize: number;
  /** 0–1 */
  progress: number;
  state: 'uploading' | 'failed';
  errorMessage: string | null;
  abort: () => void;
}

interface UploadsState {
  uploads: Upload[];
  start: (upload: Omit<Upload, 'progress' | 'state' | 'errorMessage'>) => void;
  setProgress: (id: string, progress: number) => void;
  fail: (id: string, errorMessage: string) => void;
  remove: (id: string) => void;
}

export const useUploadsStore = create<UploadsState>((set) => ({
  uploads: [],
  start: (upload) =>
    set((state) => ({
      uploads: [
        ...state.uploads,
        { ...upload, progress: 0, state: 'uploading', errorMessage: null },
      ],
    })),
  setProgress: (id, progress) =>
    set((state) => ({
      uploads: state.uploads.map((upload) => (upload.id === id ? { ...upload, progress } : upload)),
    })),
  fail: (id, errorMessage) =>
    set((state) => ({
      uploads: state.uploads.map((upload) =>
        upload.id === id ? { ...upload, state: 'failed', errorMessage } : upload,
      ),
    })),
  remove: (id) => set((state) => ({ uploads: state.uploads.filter((u) => u.id !== id) })),
}));
