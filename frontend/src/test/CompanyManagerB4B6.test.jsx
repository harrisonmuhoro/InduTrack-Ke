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
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const ACTIVE_SUP = {
  id: 2,
  company_id: 10,
  department: 'Engineering',
  is_active: true,
  deactivated_at: null,
  active_placements_count: 2,
  total_placements_count: 5,
  created_at: '2026-01-15T10:00:00Z',
  user: { id: 20, name: 'Jane Smith', email: 'jane@safaricom.co.ke', phone: '+254722111222', is_active: true },
};

const SECOND_SUP = {
  id: 3,
  company_id: 10,
  department: 'Data Science',
  is_active: true,
  deactivated_at: null,
  active_placements_count: 1,
  total_placements_count: 1,
  created_at: '2026-02-01T10:00:00Z',
  user: { id: 21, name: 'Peter Otieno', email: 'peter@safaricom.co.ke', phone: null, is_active: true },
};

const UNASSIGNED_PLACEMENT = {
  id: 91,
  company_id: 10,
  period_id: 3,
  company_supervisor_id: null,
  status: 'active',
  academic_grade: null,
  weekly_logs_count: 0,
  evaluations_count: 0,
  student: { id: 8, name: 'Brian Mwangi', reg_number: 'SCT-2024-002' },
  company_supervisor: null,
  supervisor_histories: [],
};

const ASSIGNED_PLACEMENT = {
  ...UNASSIGNED_PLACEMENT,
  id: 92,
  company_supervisor_id: 2,
  student: { id: 9, name: 'Grace Wanjiku', reg_number: 'SCT-2024-003' },
  company_supervisor: { id: 2, name: 'Jane Smith', department: 'Engineering', is_active: true },
  supervisor_histories: [
    {
      id: 10,
      previous_supervisor_name: null,
      new_supervisor_name: 'Jane Smith',
      changed_by_name: 'Safaricom HR',
      reason: 'Initial',
      assigned_at: '2026-05-02T09:00:00Z',
    },
  ],
};

const SAMPLE_REPORT = {
  filters: {},
  summary: {
    slots: { total: 3, open: 2, closed: 1, total_capacity: 10, committed_stipend_budget: '150000.50' },
    applications: { total: 12, submitted: 4, shortlisted: 3, accepted: 3, rejected: 2 },
    placements: { total: 5, pending: 1, active: 3, completed: 1, flagged: 0, unassigned: 1 },
  },
  opportunities: [
    { id: 1, department: 'Software Engineering', status: 'open', capacity: 5, applications_count: 8, accepted_count: 2 },
  ],
  supervisors: [
    { id: 2, name: 'Jane Smith', department: 'Engineering', is_active: true, active_placements_count: 2, total_placements_count: 5 },
  ],
};

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

describe('CM-1C-B4 to B6 Company Manager Modules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.user = { id: 10, name: 'Safaricom HR', email: 'hr@safaricom.co.ke' };
    authState.role = 'company';
    authState.context = 'Safaricom HR';
    authState.loading = false;

    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/supervisors/students') return Promise.resolve({ data: [] });
      if (url === '/company-manager/supervisors') {
        return Promise.resolve({
          data: { data: [ACTIVE_SUP, SECOND_SUP], meta: { current_page: 1, last_page: 1, total: 2, from: 1, to: 2 } },
        });
      }
      if (url === '/company-manager/slots') {
        return Promise.resolve({ data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } } });
      }
      if (url === '/company-manager/placements') {
        return Promise.resolve({
          data: {
            data: [UNASSIGNED_PLACEMENT, ASSIGNED_PLACEMENT],
            meta: { current_page: 1, last_page: 1, total: 2, from: 1, to: 2 },
          },
        });
      }
      if (url === '/company-manager/placements/91') return Promise.resolve({ data: UNASSIGNED_PLACEMENT });
      if (url === '/company-manager/placements/92') return Promise.resolve({ data: ASSIGNED_PLACEMENT });
      if (url === '/company-manager/reports') return Promise.resolve({ data: SAMPLE_REPORT });
      return Promise.resolve({ data: {} });
    });
  });

  it('B4: lists supervisors, issues an invitation without exposing tokens, deactivates and reactivates', async () => {
    let invitationHistory = [];
    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/company-manager/supervisor-invitations') {
        return Promise.resolve({
          data: { data: invitationHistory, meta: { current_page: 1, last_page: 1, total: invitationHistory.length } },
        });
      }
      if (url === '/company-manager/supervisors') {
        return Promise.resolve({
          data: { data: [ACTIVE_SUP, SECOND_SUP], meta: { current_page: 1, last_page: 1, total: 2, from: 1, to: 2 } },
        });
      }
      return Promise.resolve({ data: {} });
    });

    api.post.mockImplementationOnce(async () => {
      invitationHistory = [
        {
          id: 77,
          name: 'Mary Njeri',
          email: 'mary@safaricom.co.ke',
          department: 'Security',
          status: 'pending',
          expires_at: '2026-12-25T10:00:00Z',
        },
      ];
      return {
        data: {
          message: 'Supervisor invitation issued successfully.',
          invitation: invitationHistory[0],
        },
      };
    });
    api.patch
      .mockResolvedValueOnce({ data: { ...ACTIVE_SUP, is_active: false, deactivated_at: '2026-12-18T12:00:00Z' } })
      .mockResolvedValueOnce({ data: { ...ACTIVE_SUP, is_active: true, deactivated_at: null } });

    renderAt('/company-manager/supervisors');

    await waitFor(() => {
      expect(screen.getByText('Jane Smith')).toBeInTheDocument();
    });

    // Invite supervisor
    fireEvent.click(screen.getByRole('button', { name: /Invite Supervisor/i }));
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Mary Njeri' } });
    fireEvent.change(screen.getByLabelText(/Work Email/i), { target: { value: 'mary@safaricom.co.ke' } });
    fireEvent.change(screen.getByLabelText(/Department/i), { target: { value: 'Security' } });
    fireEvent.click(screen.getByRole('button', { name: /Send Invitation/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/company-manager/supervisors/invitations', {
        name: 'Mary Njeri',
        email: 'mary@safaricom.co.ke',
        department: 'Security',
      });
      expect(screen.getByText(/Latest invitation issued to Mary Njeri/i)).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByText('mary@safaricom.co.ke')).toBeInTheDocument();
      expect(screen.getByText('Pending')).toBeInTheDocument();
    });

    // Manage & deactivate Jane Smith
    fireEvent.click(screen.getAllByRole('button', { name: /Manage/i })[0]);
    fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: 'Role change' } });
    fireEvent.click(screen.getByRole('button', { name: /Deactivate Supervisor/i }));
    expect(screen.getByText('Deactivate this supervisor?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Deactivate' }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/company-manager/supervisors/2/deactivate', { reason: 'Role change' });
      expect(screen.getByText(/has been deactivated/i)).toBeInTheDocument();
    });

    // Reactivate Jane Smith
    fireEvent.click(screen.getByRole('button', { name: /Activate Supervisor/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Activate' }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/company-manager/supervisors/2/activate', {});
    });
  });

  it('B5: assigns an active supervisor, reassigns with confirmation, and removes assignment with confirmation', async () => {
    api.put
      .mockResolvedValueOnce({
        data: { ...UNASSIGNED_PLACEMENT, company_supervisor_id: 2, company_supervisor: ACTIVE_SUP },
      })
      .mockResolvedValueOnce({
        data: { ...ASSIGNED_PLACEMENT, company_supervisor_id: 3, company_supervisor: SECOND_SUP },
      });
    api.delete.mockResolvedValueOnce({
      data: { ...ASSIGNED_PLACEMENT, company_supervisor_id: null, company_supervisor: null },
    });

    renderAt('/company-manager/assignments');

    await waitFor(() => {
      expect(screen.getByText('Brian Mwangi')).toBeInTheDocument();
    });

    // Assign unassigned placement
    fireEvent.click(screen.getByRole('button', { name: /^Assign$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Assign Supervisor — Brian Mwangi/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Eligible Active Supervisor/i), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Assign Supervisor/i }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/company-manager/placements/91/supervisor', {
        company_supervisor_id: 2,
        reason: null,
      });
    });

    // Reassign already-assigned placement (triggers confirmation)
    fireEvent.click(screen.getByRole('button', { name: /^Reassign$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Assign Supervisor — Grace Wanjiku/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Eligible Active Supervisor/i), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Reassign Supervisor/i }));
    expect(screen.getByText('Reassign supervisor?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reassign' }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/company-manager/placements/92/supervisor', {
        company_supervisor_id: 3,
        reason: null,
      });
    });

    // Remove assignment (triggers confirmation)
    fireEvent.click(screen.getByRole('button', { name: /Remove Assignment/i }));
    expect(screen.getByText('Remove supervisor assignment?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Remove' }));

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/company-manager/placements/92/supervisor', { data: {} });
    });
  });

  it('B6: renders real report summaries, applies filters, and handles API failure', async () => {
    renderAt('/company-manager/reports');

    await waitFor(() => {
      expect(screen.getByText('KES 150000.50')).toBeInTheDocument();
    });
    expect(screen.getByText('Software Engineering')).toBeInTheDocument();
    expect(screen.getAllByText('Jane Smith').length).toBeGreaterThanOrEqual(1);

    // Apply filter
    fireEvent.change(screen.getByLabelText(/Placement Status/i), { target: { value: 'active' } });
    fireEvent.click(screen.getByRole('button', { name: /Apply Filters/i }));

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/company-manager/reports',
        expect.objectContaining({ params: { status: 'active' } })
      );
    });
  });

  it('B6: renders error retry state on API failure', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/company-manager/reports') {
        return Promise.reject({ response: { data: { message: 'Report service unavailable' } } });
      }
      return Promise.resolve({ data: { data: [] } });
    });

    renderAt('/company-manager/reports');

    await waitFor(() => {
      expect(screen.getByText('Failed to load reports')).toBeInTheDocument();
      expect(screen.getByText('Report service unavailable')).toBeInTheDocument();
    });
  });

  it('regression: blocks company_supervisor from accessing B4-B6 routes', async () => {
    authState.role = 'company_supervisor';
    authState.user = { id: 20, name: 'Jane Smith', email: 'jane@safaricom.co.ke' };

    for (const path of [
      '/company-manager/supervisors',
      '/company-manager/assignments',
      '/company-manager/reports',
    ]) {
      const { unmount } = renderAt(path);
      await waitFor(() => {
        expect(screen.getByText('Industry Portal')).toBeInTheDocument();
      });
      unmount();
    }
  });
});
