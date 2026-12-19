import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import InstitutionReports from '../pages/institution/InstitutionReports';
import api from '../axios';

vi.mock('../axios', () => ({
  default: { get: vi.fn() },
}));

describe('Institution reports and exports', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders weighted evaluation and compliance summaries with CSV exports', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/admin/reports/evaluations') {
        return Promise.resolve({
          data: {
            summary: {
              total_placements: 2,
              company_evaluations: 2,
              academic_evaluations: 1,
              completed_scores: 1,
              average_final_score: 82.5,
            },
            rows: [{
              placement_id: 1,
              student: 'John Doe',
              registration_number: 'P1/1/2026',
              company: 'Safaricom PLC',
              status: 'completed',
              company_score: 90,
              academic_score: 75,
              final_score: 82.5,
            }],
          },
        });
      }
      return Promise.resolve({
        data: {
          total_active_placements: 2,
          submitted_logbooks_this_week: 4,
          inactive_students_count: 1,
          unresolved_flags: 0,
        },
      });
    });

    render(<MemoryRouter><InstitutionReports /></MemoryRouter>);

    await waitFor(() => expect(screen.getByText('John Doe')).toBeInTheDocument());
    expect(screen.getByText('82.50%')).toBeInTheDocument();
    expect(screen.getByText('Evaluation & Weighted Grade Report')).toBeInTheDocument();
    expect(screen.getByText('Export evaluations CSV')).toHaveAttribute('href', 'http://localhost:8000/api/admin/reports/evaluations?format=csv');
    expect(screen.getByText('Unresolved flags')).toBeInTheDocument();
  });
});
