import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { setMockDocuments } from '@/mocks/handlers';
import type { Doc } from '@/lib/api/types';
import { renderWithProviders, resetStores } from '@/test/renderApp';
import { DocumentsPanel } from './DocumentsPanel';

function doc(overrides: Partial<Doc> = {}): Doc {
  return {
    id: 'doc_1',
    filename: 'agreement.pdf',
    page_count: 14,
    status: 'ready',
    image_count: 0,
    image_only_page_count: 0,
    error: null,
    byte_size: 318_112,
    created_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

beforeEach(resetStores);

describe('DocumentsPanel', () => {
  it('shows the first-run empty state when nothing is indexed', async () => {
    setMockDocuments([]);
    renderWithProviders(<DocumentsPanel />);

    expect(await screen.findByText('No documents yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add documents' })).toBeInTheDocument();
  });

  it('states each status in words, not colour alone', async () => {
    setMockDocuments([
      doc({ id: 'a', filename: 'ready.pdf' }),
      doc({ id: 'b', filename: 'busy.pdf', status: 'processing', page_count: null }),
      doc({
        id: 'c',
        filename: 'broken.pdf',
        status: 'failed',
        page_count: null,
        error: 'No text layer found.',
      }),
    ]);
    renderWithProviders(<DocumentsPanel />);

    expect(await screen.findByText('Ready')).toBeInTheDocument();
    expect(screen.getByText('Indexing')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('No text layer found.')).toBeInTheDocument();
  });

  it('mentions image-only pages as one line of text', async () => {
    setMockDocuments([doc({ image_only_page_count: 3 })]);
    renderWithProviders(<DocumentsPanel />);

    expect(
      await screen.findByText('3 pages are images, so their text is not searchable'),
    ).toBeInTheDocument();
  });

  it('uses the singular when only one page is an image', async () => {
    setMockDocuments([doc({ image_only_page_count: 1 })]);
    renderWithProviders(<DocumentsPanel />);

    expect(
      await screen.findByText('1 page is an image, so its text is not searchable'),
    ).toBeInTheDocument();
  });

  it('reports the selection only once something is ticked', async () => {
    setMockDocuments([
      doc({ id: 'a', filename: 'one.pdf' }),
      doc({ id: 'b', filename: 'two.pdf' }),
    ]);
    renderWithProviders(<DocumentsPanel />);

    // Nothing selected: the composer states the scope, so this panel stays quiet.
    await screen.findByText('one.pdf');
    expect(screen.queryByText(/selected$/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Search one.pdf' }));
    expect(screen.getByText('1 of 2 selected')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByText('1 of 2 selected')).not.toBeInTheDocument();
  });

  it('offers no checkbox for a document that is not ready to search', async () => {
    setMockDocuments([doc({ status: 'processing', page_count: null })]);
    renderWithProviders(<DocumentsPanel />);

    await screen.findByText('Indexing');
    expect(screen.getByRole('checkbox', { name: 'Search agreement.pdf' })).toHaveClass('invisible');
  });

  it('removes a document from the list when it is deleted', async () => {
    setMockDocuments([
      doc({ id: 'a', filename: 'one.pdf' }),
      doc({ id: 'b', filename: 'two.pdf' }),
    ]);
    renderWithProviders(<DocumentsPanel />);

    const list = await screen.findByRole('list');
    await userEvent.click(screen.getByRole('button', { name: 'Remove one.pdf' }));

    await waitFor(() => {
      expect(within(list).queryByText('one.pdf')).not.toBeInTheDocument();
    });
    expect(within(list).getByText('two.pdf')).toBeInTheDocument();
  });
});
