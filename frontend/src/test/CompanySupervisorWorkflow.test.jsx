import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CompanyOverview from '../pages/company/CompanyOverview';
import CompanyApplicants from '../pages/company/CompanyApplicants';
import api from '../axios';

vi.mock('../axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { name: 'Administrator' }, context: 'Administrator', logout: vi.fn() }),
}));

describe('legacy supervisor workflow states', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps the weekly-log submission interface available for super-admin routing', async () => {
    api.get.mockResolvedValue({ data: [] });
    render(<MemoryRouter><CompanyOverview /></MemoryRouter>);
    expect(await screen.findByRole('button', { name: /Submit Weekly Log/i })).toBeInTheDocument();
  });

  it('shows a neutral access-denied message when a placement request returns an unspecified 403', async () => {
    api.get.mockRejectedValue({ response: { status: 403 } });
    render(<MemoryRouter><CompanyOverview /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent(/do not currently have permission/i);
    expect(screen.queryByText('No students assigned yet.')).not.toBeInTheDocument();
  });

  it('identifies company-scope conflicts only when the API explicitly reports them', async () => {
    api.get.mockRejectedValue({ response: { status: 403, data: { message: 'Supervisor company scope is inconsistent.' } } });
    render(<MemoryRouter><CompanyOverview /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent(/manager and supervisor assignments do not match/i);
  });

  it('does not convert a retired applicant endpoint 403 into an empty inbox', async () => {
    api.get.mockRejectedValue({ response: { status: 403 } });
    render(<MemoryRouter><CompanyApplicants /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Applicant access is no longer available/i);
    expect(screen.queryByText('No applicants yet for this slot.')).not.toBeInTheDocument();
  });

  it('renders a successful legacy applicant response with the resource shape', async () => {
    api.get.mockResolvedValue({ data: [{
      id: 17,
      status: 'submitted',
      cover_letter: 'Application details',
      student: { name: 'Alice Applicant', email: 'alice@example.test', reg_number: 'A/001/2026', department: 'Computing' },
    }] });
    render(<MemoryRouter><CompanyApplicants /></MemoryRouter>);
    expect(await screen.findByText('Alice Applicant')).toBeInTheDocument();
  });

  it('renders the legacy nested student shape during rollout compatibility', async () => {
    api.get.mockResolvedValue({ data: [{
      id: 18,
      status: 'submitted',
      student: { user: { name: 'Nested Applicant' }, reg_number: 'N/001/2026', department: 'Computing' },
    }] });
    render(<MemoryRouter><CompanyApplicants /></MemoryRouter>);
    expect(await screen.findByText('Nested Applicant')).toBeInTheDocument();
  });
});
