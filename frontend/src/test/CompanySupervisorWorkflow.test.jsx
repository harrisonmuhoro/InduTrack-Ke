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

  it('shows an account-reconciliation error for forbidden placement access', async () => {
    api.get.mockRejectedValue({ response: { status: 403 } });
    render(<MemoryRouter><CompanyOverview /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent(/conflicting company assignments/i);
    expect(screen.queryByText('No students assigned yet.')).not.toBeInTheDocument();
  });

  it('does not convert a retired applicant endpoint 403 into an empty inbox', async () => {
    api.get.mockRejectedValue({ response: { status: 403 } });
    render(<MemoryRouter><CompanyApplicants /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Applicant access is no longer available/i);
    expect(screen.queryByText('No applicants yet for this slot.')).not.toBeInTheDocument();
  });
});
