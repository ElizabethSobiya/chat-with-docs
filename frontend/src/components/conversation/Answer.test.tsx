import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Passage } from '@/lib/api/types';
import { Answer } from './Answer';

const passage: Passage = {
  id: 'psg_1',
  documentId: 'doc_1',
  filename: 'agreement.pdf',
  page: 4,
  text: 'Some passage text.',
  matchedSentence: null,
};

describe('Answer', () => {
  it('turns a resolved marker into a labelled citation chip', async () => {
    const onCitationClick = vi.fn();
    render(
      <Answer
        text="The deposit is five weeks of rent [1]."
        citations={[{ marker: 1, passageId: 'psg_1' }]}
        passages={[passage]}
        activePassageId={null}
        onCitationClick={onCitationClick}
      />,
    );

    const chip = screen.getByRole('button', { name: 'Source 1: agreement.pdf, page 4' });
    expect(chip).toHaveTextContent('1');

    await userEvent.click(chip);
    expect(onCitationClick).toHaveBeenCalledWith('psg_1');
  });

  it('leaves an unresolved marker as literal text instead of dropping it', () => {
    render(
      <Answer
        text="Pending citation [2] arrives late."
        citations={[]}
        passages={[]}
        activePassageId={null}
        onCitationClick={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/Pending citation \[2\] arrives late\./)).toBeInTheDocument();
  });

  it('marks the chip for the passage currently open in the source panel', () => {
    render(
      <Answer
        text="Rent is reviewed yearly [1]."
        citations={[{ marker: 1, passageId: 'psg_1' }]}
        passages={[passage]}
        activePassageId="psg_1"
        onCitationClick={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /Source 1/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('splits the answer into paragraphs on a blank line', () => {
    const { container } = render(
      <Answer
        text={'First paragraph.\n\nSecond paragraph.'}
        citations={[]}
        passages={[]}
        activePassageId={null}
        onCitationClick={vi.fn()}
      />,
    );

    expect(container.querySelectorAll('p')).toHaveLength(2);
  });
});
