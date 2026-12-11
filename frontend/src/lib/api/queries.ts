import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUploadsStore } from '@/store/uploads';
import { makeId } from '@/lib/utils/id';
import { ApiError, deleteDocument, listDocuments, uploadDocument } from './client';
import type { Doc } from './types';

export const queryKeys = {
  documents: ['documents'] as const,
};

/** Polls while anything is still indexing, then goes quiet. */
export function useDocuments() {
  return useQuery({
    queryKey: queryKeys.documents,
    queryFn: listDocuments,
    refetchInterval: (query) => {
      const docs = query.state.data;
      return docs?.some((doc) => doc.status === 'pending' || doc.status === 'processing')
        ? 2000
        : false;
    },
  });
}

export function useUploadDocuments() {
  const queryClient = useQueryClient();
  const { start, setProgress, fail, remove } = useUploadsStore.getState();

  return useMutation({
    mutationFn: async (files: File[]) => {
      await Promise.all(
        files.map(async (file) => {
          const id = makeId('upload');
          const controller = new AbortController();
          start({
            id,
            filename: file.name,
            byteSize: file.size,
            abort: () => controller.abort(),
          });

          try {
            const created = await uploadDocument(file, {
              onProgress: (fraction) => setProgress(id, fraction),
              signal: controller.signal,
            });
            // Show the real row immediately; the poll will keep it current.
            queryClient.setQueryData<Doc[]>(queryKeys.documents, (previous) =>
              previous ? [created, ...previous] : [created],
            );
            remove(id);
          } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') {
              remove(id);
              return;
            }
            fail(id, error instanceof ApiError ? error.message : 'The upload failed.');
          }
        }),
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.documents }),
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteDocument,
    onSuccess: (_result, documentId) => {
      queryClient.setQueryData<Doc[]>(queryKeys.documents, (previous) =>
        previous?.filter((doc) => doc.id !== documentId),
      );
    },
  });
}
