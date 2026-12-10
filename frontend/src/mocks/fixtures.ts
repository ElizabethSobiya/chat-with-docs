import type { Doc, Passage } from '@/lib/api/types';

export const documents: Doc[] = [
  {
    id: 'doc_tenancy',
    filename: 'Residential-Tenancy-Agreement-2024.pdf',
    pageCount: 14,
    status: 'ready',
    imageOnlyPageCount: 0,
    failureReason: null,
    byteSize: 318_112,
    uploadedAt: '2026-11-28T09:14:00Z',
  },
  {
    id: 'doc_report',
    filename: 'Hartley-Annual-Report-2023.pdf',
    pageCount: 86,
    status: 'ready',
    imageOnlyPageCount: 3,
    failureReason: null,
    byteSize: 4_812_904,
    uploadedAt: '2026-11-28T09:16:00Z',
  },
  {
    id: 'doc_rules',
    filename: 'building-rules.txt',
    pageCount: 2,
    status: 'indexing',
    imageOnlyPageCount: 0,
    failureReason: null,
    byteSize: 11_204,
    uploadedAt: '2026-12-10T08:02:00Z',
  },
  {
    id: 'doc_scan',
    filename: 'inspection-notes-scanned.pdf',
    pageCount: null,
    status: 'failed',
    imageOnlyPageCount: 0,
    failureReason: 'No text layer found. This file looks like a photo scan.',
    byteSize: 2_140_388,
    uploadedAt: '2026-12-09T17:41:00Z',
  },
];

export const passages: Passage[] = [
  {
    id: 'psg_deposit_amount',
    documentId: 'doc_tenancy',
    filename: 'Residential-Tenancy-Agreement-2024.pdf',
    page: 4,
    text: 'Clause 7.1 — Security deposit. On signing this agreement the Tenant shall pay to the Landlord a security deposit equal to five weeks of rent. The deposit shall be held in a government-approved tenancy deposit scheme within thirty days of receipt, and the Tenant shall be given the scheme reference in writing. No part of the deposit may be treated as rent in advance.',
    matchedSentence:
      'On signing this agreement the Tenant shall pay to the Landlord a security deposit equal to five weeks of rent.',
  },
  {
    id: 'psg_deposit_return',
    documentId: 'doc_tenancy',
    filename: 'Residential-Tenancy-Agreement-2024.pdf',
    page: 5,
    text: 'Clause 7.4 — Return of the deposit. The deposit, less any deductions agreed in writing or determined by the scheme adjudicator, shall be returned to the Tenant within ten working days of the end of the tenancy. Deductions may be made only for unpaid rent, damage beyond fair wear and tear, or the cost of removing items left at the property.',
    matchedSentence:
      'shall be returned to the Tenant within ten working days of the end of the tenancy',
  },
  {
    id: 'psg_pets',
    documentId: 'doc_tenancy',
    filename: 'Residential-Tenancy-Agreement-2024.pdf',
    page: 9,
    text: 'Clause 12.3 — Animals. The Tenant shall not keep any animal, bird, reptile or fish at the property without the prior written consent of the Landlord, which shall not be unreasonably withheld. Where consent is given the Landlord may require the property to be professionally treated for fleas at the end of the tenancy.',
    matchedSentence:
      'The Tenant shall not keep any animal, bird, reptile or fish at the property without the prior written consent of the Landlord, which shall not be unreasonably withheld.',
  },
  {
    id: 'psg_revenue',
    documentId: 'doc_report',
    filename: 'Hartley-Annual-Report-2023.pdf',
    page: 31,
    text: 'Group revenue for the year ended 31 December 2023 was £412.6m, an increase of 8.4% on the prior year (2022: £380.6m). Growth was concentrated in the services division, which grew 19.2% and now accounts for 34% of group revenue. Product revenue was broadly flat at £272.3m.',
    matchedSentence:
      'Group revenue for the year ended 31 December 2023 was £412.6m, an increase of 8.4% on the prior year (2022: £380.6m).',
  },
  {
    id: 'psg_headcount',
    documentId: 'doc_report',
    filename: 'Hartley-Annual-Report-2023.pdf',
    page: 47,
    text: 'Average headcount across the group rose to 2,140 (2022: 1,988). The increase reflects investment in the services division and the full-year effect of the Ardwick acquisition. Staff costs were £148.2m, representing 35.9% of revenue.',
    matchedSentence: 'Average headcount across the group rose to 2,140 (2022: 1,988).',
  },
];

export function findPassage(id: string): Passage | undefined {
  return passages.find((passage) => passage.id === id);
}
