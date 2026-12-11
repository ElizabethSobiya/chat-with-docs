import type { Citation, Doc } from '@/lib/api/types';

export const documents: Doc[] = [
  {
    id: 'doc_tenancy',
    filename: 'Residential-Tenancy-Agreement-2024.pdf',
    status: 'ready',
    page_count: 14,
    image_count: 0,
    image_only_page_count: 0,
    byte_size: 318_112,
    error: null,
    created_at: '2026-11-28T09:14:00Z',
  },
  {
    id: 'doc_report',
    filename: 'Hartley-Annual-Report-2023.pdf',
    status: 'ready',
    page_count: 86,
    image_count: 11,
    image_only_page_count: 3,
    byte_size: 4_812_904,
    error: null,
    created_at: '2026-11-28T09:16:00Z',
  },
  {
    id: 'doc_rules',
    filename: 'building-rules.pdf',
    status: 'processing',
    page_count: null,
    image_count: 0,
    image_only_page_count: 0,
    byte_size: 11_204,
    error: null,
    created_at: '2026-12-10T08:02:00Z',
  },
  {
    id: 'doc_scan',
    filename: 'inspection-notes-scanned.pdf',
    status: 'failed',
    page_count: null,
    image_count: 0,
    image_only_page_count: 0,
    byte_size: 2_140_388,
    error: 'No text layer found. This file looks like a photo scan.',
    created_at: '2026-12-09T17:41:00Z',
  },
];

export const citations: Record<string, Citation> = {
  deposit_amount: {
    n: 1,
    document_id: 'doc_tenancy',
    filename: 'Residential-Tenancy-Agreement-2024.pdf',
    page: 4,
    snippet:
      'Clause 7.1 — Security deposit. On signing this agreement the Tenant shall pay to the Landlord a security deposit equal to five weeks of rent. The deposit shall be held in a government-approved tenancy deposit scheme within thirty days of receipt, and the Tenant shall be given the scheme reference in writing. No part of the deposit may be treated as rent in advance.',
    content_type: 'text',
  },
  deposit_return: {
    n: 2,
    document_id: 'doc_tenancy',
    filename: 'Residential-Tenancy-Agreement-2024.pdf',
    page: 5,
    snippet:
      'Clause 7.4 — Return of the deposit. The deposit, less any deductions agreed in writing or determined by the scheme adjudicator, shall be returned to the Tenant within ten working days of the end of the tenancy. Deductions may be made only for unpaid rent, damage beyond fair wear and tear, or the cost of removing items left at the property.',
    content_type: 'text',
  },
  pets: {
    n: 1,
    document_id: 'doc_tenancy',
    filename: 'Residential-Tenancy-Agreement-2024.pdf',
    page: 9,
    snippet:
      'Clause 12.3 — Animals. The Tenant shall not keep any animal, bird, reptile or fish at the property without the prior written consent of the Landlord, which shall not be unreasonably withheld. Where consent is given the Landlord may require the property to be professionally treated for fleas at the end of the tenancy.',
    content_type: 'text',
  },
  revenue: {
    n: 1,
    document_id: 'doc_report',
    filename: 'Hartley-Annual-Report-2023.pdf',
    page: 31,
    snippet:
      'Group revenue for the year ended 31 December 2023 was £412.6m, an increase of 8.4% on the prior year (2022: £380.6m). Growth was concentrated in the services division, which grew 19.2% and now accounts for 34% of group revenue. Product revenue was broadly flat at £272.3m.',
    content_type: 'text',
  },
  headcount: {
    n: 2,
    document_id: 'doc_report',
    filename: 'Hartley-Annual-Report-2023.pdf',
    page: 47,
    snippet:
      'Average headcount across the group rose to 2,140 (2022: 1,988). The increase reflects investment in the services division and the full-year effect of the Ardwick acquisition. Staff costs were £148.2m, representing 35.9% of revenue.',
    content_type: 'text',
  },
};
