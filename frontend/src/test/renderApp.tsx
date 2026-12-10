import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { TooltipProvider } from '@/components/primitives/Tooltip';
import { useConversationStore } from '@/store/conversation';
import { useUiStore } from '@/store/ui';

/** A fresh client per test so one test's cache never leaks into the next. */
export function renderWithProviders(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{ui}</TooltipProvider>
    </QueryClientProvider>,
  );
}

/** Zustand stores are module singletons; reset them between tests. */
export function resetStores() {
  useConversationStore.setState({ turns: [], controller: null });
  useUiStore.setState({ selectedDocumentIds: [], source: null });
}
