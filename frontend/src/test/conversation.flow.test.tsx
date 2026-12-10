import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppShell } from '@/components/AppShell';
import { setMockDocuments } from '@/mocks/handlers';
import { documents } from '@/mocks/fixtures';
import { renderWithProviders, resetStores } from './renderApp';
import { setViewport } from './viewport';

const readyOnly = documents.filter((doc) => doc.status === 'ready');

/** The composer stays disabled until a ready document has loaded. */
async function readyComposer() {
  const box = await screen.findByRole('textbox', {
    name: 'Ask a question about your documents',
  });
  await waitFor(() => expect(box).toBeEnabled());
  return box;
}

async function ask(question: string) {
  const box = await readyComposer();
  await userEvent.type(box, question);
  await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
}

beforeEach(() => {
  resetStores();
  setMockDocuments(readyOnly);
});

describe('asking a question', () => {
  it('sets the question as a heading and the answer below it', async () => {
    renderWithProviders(<AppShell />);
    await ask('What is the deposit?');

    expect(
      await screen.findByRole('heading', { name: 'What is the deposit?', level: 3 }),
    ).toBeInTheDocument();

    await waitFor(() => expect(screen.getByText(/five weeks of rent/)).toBeInTheDocument(), {
      timeout: 5000,
    });
  });

  it('announces the streaming answer politely and stops being busy when done', async () => {
    const { container } = renderWithProviders(<AppShell />);
    await ask('What is the deposit?');

    const live = await waitFor(() => {
      const node = container.querySelector('[aria-live="polite"]');
      expect(node).not.toBeNull();
      return node!;
    });

    expect(live).toHaveAttribute('aria-busy', 'true');
    await waitFor(() => expect(live).toHaveAttribute('aria-busy', 'false'), { timeout: 8000 });
  });

  it('opens the cited passage in the source panel, highlighting the matched sentence', async () => {
    setViewport('desktop');
    renderWithProviders(<AppShell />);
    await ask('What is the deposit?');

    const chip = await waitFor(() => screen.getAllByRole('button', { name: /^Source 1:/ })[0]!, {
      timeout: 8000,
    });
    await userEvent.click(chip);

    const panel = await screen.findByRole('complementary', { name: 'Source' });
    // Filename and page are separate spans so the page survives truncation.
    expect(within(panel).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Residential-Tenancy-Agreement-2024.pdf · p. 4',
    );

    const mark = panel.querySelector('mark');
    expect(mark).toHaveTextContent(
      'On signing this agreement the Tenant shall pay to the Landlord a security deposit equal to five weeks of rent.',
    );
  });

  it('closes the source panel on Escape', async () => {
    setViewport('desktop');
    renderWithProviders(<AppShell />);
    await ask('What is the deposit?');

    const chip = await waitFor(() => screen.getAllByRole('button', { name: /^Source 1:/ })[0]!, {
      timeout: 8000,
    });
    await userEvent.click(chip);
    await screen.findByRole('complementary', { name: 'Source' });

    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('complementary', { name: 'Source' })).not.toBeInTheDocument(),
    );
  });

  it('says plainly when the documents hold no answer', async () => {
    renderWithProviders(<AppShell />);
    await ask('Where is the bicycle parking?');

    expect(
      await screen.findByText('No answer in the selected documents.', undefined, {
        timeout: 5000,
      }),
    ).toBeInTheDocument();
  });

  it('flags a partly supported answer rather than presenting it flatly', async () => {
    renderWithProviders(<AppShell />);
    await ask('Can I keep a dog?');

    expect(
      await screen.findByText(/Partly supported/, undefined, { timeout: 8000 }),
    ).toBeInTheDocument();
  });

  it('reports a failure in place and offers a retry', async () => {
    renderWithProviders(<AppShell />);
    await ask('please fail');

    expect(
      await screen.findByText('The answer could not be generated.', undefined, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('The retrieval service timed out after 30 seconds.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
  });
});

describe('the composer', () => {
  it('cannot be used until something is ready to search, and says why', async () => {
    setMockDocuments([
      {
        id: 'doc_busy',
        filename: 'busy.pdf',
        pageCount: null,
        status: 'indexing',
        imageOnlyPageCount: 0,
        failureReason: null,
        byteSize: 1024,
        uploadedAt: '2026-12-10T08:00:00Z',
      },
    ]);
    renderWithProviders(<AppShell />);

    const box = await screen.findByRole('textbox', {
      name: 'Ask a question about your documents',
    });
    await waitFor(() => expect(box).toBeDisabled());
    expect(await screen.findByText('One document is still indexing')).toBeInTheDocument();
  });

  it('sends on Enter and keeps Shift+Enter for a new line', async () => {
    renderWithProviders(<AppShell />);
    const box = await readyComposer();

    await userEvent.type(box, 'First line{Shift>}{Enter}{/Shift}second line');
    expect(box).toHaveValue('First line\nsecond line');
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();

    await userEvent.type(box, '{Enter}');
    // Asserted on text rather than the accessible name, which keeps the newline.
    const heading = await screen.findByRole('heading', { level: 3 });
    expect(heading).toHaveTextContent('First line second line');
    expect(box).toHaveValue('');
  });
});
