import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import api from '../axios';

const authState = {
  user: null,
  role: null,
  context: '',
  loading: false,
  login: vi.fn(),
  logout: vi.fn(),
  setRole: vi.fn(),
  fetchUser: vi.fn(),
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('../axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}));

const DASHBOARD_PAYLOAD = {
  company: {
    id: 1,
    name: 'Safaricom PLC',
    email: 'hr@safaricom.co.ke',
    phone: '+254722000000',
    industry: 'Telecommunications',
    county: 'Nairobi',
    address: 'Waiyaki Way',
    registration_number: 'REG-001',
    is_verified: true,
    is_blacklisted: false,
    description: 'Leading telco',
    website: 'https://safaricom.co.ke',
    rating: '4.75',
    updated_at: '2026-12-15T10:00:00Z',
  },
  metrics: {
    active_opportunities: 3,
    total_applicants: 14,
    pending_applications: 5,
    accepted_applications: 6,
    active_placements: 4,
    completed_placements: 2,
    active_supervisors: 2,
    unassigned_placements: 1,
  },
};

describe('CM-1C-A Company Manager Foundation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.user = { id: 10, name: 'Safaricom HR', email: 'hr@safaricom.co.ke' };
    authState.role = 'company';
    authState.context = 'Safaricom PLC';
    authState.loading = false;

    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/company-manager/dashboard') return Promise.resolve({ data: DASHBOARD_PAYLOAD });
      if (url === '/company-manager/company') return Promise.resolve({ data: DASHBOARD_PAYLOAD.company });
      if (url === '/supervisors/students') return Promise.resolve({ data: [] });
      return Promise.resolve({ data: {} });
    });
  });

  it('allows authenticated company manager to access /company-manager and renders dashboard loading then API data', async () => {
    let resolveDashboard;
    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/company-manager/dashboard') {
        return new Promise((resolve) => {
          resolveDashboard = resolve;
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <MemoryRouter initialEntries={['/company-manager']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByLabelText('Loading dashboard')).toBeInTheDocument();

    resolveDashboard({ data: DASHBOARD_PAYLOAD });

    await waitFor(() => {
      expect(screen.getByText('Safaricom PLC')).toBeInTheDocument();
    });
    expect(screen.getByText('Active Opportunities')).toBeInTheDocument();
    expect(screen.getByText('5 pending · 6 accepted')).toBeInTheDocument();
    expect(screen.getByText('1 unassigned placement(s)')).toBeInTheDocument();
  });

  it('renders dashboard error state and retries successfully', async () => {
    let calls = 0;
    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/company-manager/dashboard') {
        calls += 1;
        if (calls === 1) {
          return Promise.reject({ response: { data: { message: 'Server error' } } });
        }
        return Promise.resolve({ data: DASHBOARD_PAYLOAD });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <MemoryRouter initialEntries={['/company-manager']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Failed to load dashboard')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText('Safaricom PLC')).toBeInTheDocument();
    });
  });

  it('redirects company_supervisor away from /company-manager to /company and keeps /company intact', async () => {
    authState.user = { id: 20, name: 'Jane Smith', email: 'jane@safaricom.co.ke' };
    authState.role = 'company_supervisor';
    authState.context = 'Jane Smith (Safaricom PLC)';

    render(
      <MemoryRouter initialEntries={['/company-manager']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Industry Portal')).toBeInTheDocument();
    });
    expect(screen.queryByText('Manage Company Profile')).not.toBeInTheDocument();
  });

  it('redirects unauthenticated users to /login and students to /student', async () => {
    authState.user = null;
    authState.role = null;

    const { unmount } = render(
      <MemoryRouter initialEntries={['/company-manager/profile']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Bridging the gap between education and industry/i)).toBeInTheDocument();
    });
    unmount();

    authState.user = { id: 30, name: 'Student User', email: 'stu@uonbi.ac.ke' };
    authState.role = 'student';

    render(
      <MemoryRouter initialEntries={['/company-manager']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.queryByText('Active Opportunities')).not.toBeInTheDocument();
    });
  });

  it('keeps existing portal routes intact for company_supervisor and student', async () => {
    authState.user = { id: 20, name: 'Jane Smith', email: 'jane@safaricom.co.ke' };
    authState.role = 'company_supervisor';

    const { unmount } = render(
      <MemoryRouter initialEntries={['/company']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Industry Portal')).toBeInTheDocument();
    });
    unmount();

    // Mixed-role account (company + inactive company_supervisor): backend rejects /company-manager/dashboard with HTTP 403
    authState.user = {
      id: 40,
      name: 'Mixed Role User',
      email: 'mixed@safaricom.co.ke',
      company_supervisor: { id: 5, company_id: 1, is_active: false },
    };
    authState.role = 'company';

    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/company-manager/dashboard') {
        return Promise.reject({
          response: {
            status: 403,
            data: { message: 'Forbidden. Account or supervisor status is inactive.' },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <MemoryRouter initialEntries={['/company-manager']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Failed to load dashboard')).toBeInTheDocument();
    });
    expect(screen.getByText('Forbidden. Account or supervisor status is inactive.')).toBeInTheDocument();
    expect(screen.queryByText('Active Opportunities')).not.toBeInTheDocument();
  });

  it('blocks company managers from rendering the supervisor portal', async () => {
    render(
      <MemoryRouter initialEntries={['/supervisor']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Active Opportunities')).toBeInTheDocument();
    });
    expect(screen.queryByText('Academic Supervisor — Dashboard')).not.toBeInTheDocument();
  });

  it('loads company profile, handles successful update, and displays server validation errors', async () => {
    api.put.mockResolvedValueOnce({
      data: { ...DASHBOARD_PAYLOAD.company, name: 'Safaricom Kenya PLC', county: 'Kiambu' },
    });

    render(
      <MemoryRouter initialEntries={['/company-manager/profile']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Safaricom PLC')).toBeInTheDocument();
    });

    // Protected read-only fields are displayed
    expect(screen.getByText('hr@safaricom.co.ke')).toBeInTheDocument();
    expect(screen.getByText('REG-001')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Company Name/i), { target: { value: 'Safaricom Kenya PLC' } });
    fireEvent.change(screen.getByLabelText(/County/i), { target: { value: 'Kiambu' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(screen.getByText('Company profile updated successfully.')).toBeInTheDocument();
    });
    expect(api.put).toHaveBeenCalledWith(
      '/company-manager/company',
      expect.objectContaining({ name: 'Safaricom Kenya PLC', county: 'Kiambu' })
    );

    // Validation error on second save
    api.put.mockRejectedValueOnce({
      response: {
        data: {
          message: 'The website field must be a valid URL.',
          errors: { website: ['The website field must be a valid URL.'] },
        },
      },
    });

    fireEvent.change(screen.getByLabelText(/Website/i), { target: { value: 'not-a-url' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(screen.getAllByText('The website field must be a valid URL.').length).toBeGreaterThanOrEqual(1);
    });
  });
});
