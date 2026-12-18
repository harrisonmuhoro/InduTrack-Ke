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
  },
}));

const SAMPLE_SLOT = {
  id: 1,
  company_id: 10,
  period_id: null,
  department: 'Software Engineering',
  capacity: 4,
  required_skills: 'React, Laravel',
  duration: '12 weeks',
  has_stipend: true,
  stipend_amount: '15000.00',
  description: 'Build internal web tools.',
  status: 'open',
  applications_count: 2,
  accepted_count: 1,
};

const SAMPLE_APPLICANT = {
  id: 50,
  slot_id: 1,
  status: 'submitted',
  cover_letter: 'Passionate about full-stack engineering.',
  created_at: '2026-12-10T10:00:00Z',
  updated_at: '2026-12-10T10:00:00Z',
  student: {
    id: 7,
    reg_number: 'SCT-2024-001',
    department: 'Computer Science',
    year_of_study: 'Year 4',
    name: 'Alice Kamau',
    email: 'alice@uonbi.ac.ke',
    institution_name: 'University of Nairobi',
  },
  slot: {
    id: 1,
    department: 'Software Engineering',
    status: 'open',
    capacity: 4,
  },
};

const SAMPLE_PLACEMENT = {
  id: 90,
  company_id: 10,
  period_id: 3,
  company_supervisor_id: 2,
  status: 'active',
  academic_grade: 'A',
  weekly_logs_count: 6,
  evaluations_count: 1,
  student: {
    id: 7,
    reg_number: 'SCT-2024-001',
    department: 'Computer Science',
    year_of_study: 'Year 4',
    name: 'Alice Kamau',
    email: 'alice@uonbi.ac.ke',
    institution_name: 'University of Nairobi',
  },
  period: {
    id: 3,
    name: 'May–Aug 2026',
    start_date: '2026-05-01',
    end_date: '2026-08-31',
  },
  company_supervisor: {
    id: 2,
    department: 'Engineering',
    is_active: true,
    name: 'Jane Smith',
    email: 'jane@safaricom.co.ke',
  },
  supervisor_histories: [
    {
      id: 1,
      previous_company_supervisor_id: null,
      new_company_supervisor_id: 2,
      previous_supervisor_name: null,
      new_supervisor_name: 'Jane Smith',
      changed_by_name: 'Safaricom HR',
      reason: 'Initial assignment',
      assigned_at: '2026-05-02T09:00:00Z',
    },
  ],
};

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

describe('CM-1C-B1 to B3 Company Manager Modules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.user = { id: 10, name: 'Safaricom HR', email: 'hr@safaricom.co.ke' };
    authState.role = 'company';
    authState.context = 'Safaricom HR';
    authState.loading = false;

    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/supervisors/students') return Promise.resolve({ data: [] });
      if (url === '/company-manager/slots') {
        return Promise.resolve({
          data: { data: [SAMPLE_SLOT], meta: { current_page: 1, last_page: 1, total: 1, from: 1, to: 1 } },
        });
      }
      if (url === '/company-manager/applicants') {
        return Promise.resolve({
          data: { data: [SAMPLE_APPLICANT], meta: { current_page: 1, last_page: 1, total: 1, from: 1, to: 1 } },
        });
      }
      if (url === '/company-manager/applicants/50') {
        return Promise.resolve({ data: SAMPLE_APPLICANT });
      }
      if (url === '/company-manager/placements') {
        return Promise.resolve({
          data: { data: [SAMPLE_PLACEMENT], meta: { current_page: 1, last_page: 1, total: 1, from: 1, to: 1 } },
        });
      }
      if (url === '/company-manager/placements/90') {
        return Promise.resolve({ data: SAMPLE_PLACEMENT });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it('B1: lists, creates, edits, and closes attachment opportunities', async () => {
    // Mirrors Laravel's JsonResource response from store(): { data: opportunity }.
    api.post.mockResolvedValueOnce({ data: { data: { ...SAMPLE_SLOT, id: 2, department: 'Data Science' } } });
    api.put.mockResolvedValueOnce({ data: { ...SAMPLE_SLOT, capacity: 6 } });
    api.patch.mockResolvedValueOnce({ data: { ...SAMPLE_SLOT, status: 'closed' } });

    renderAt('/company-manager/opportunities');

    await waitFor(() => {
      expect(screen.getByText('Software Engineering')).toBeInTheDocument();
    });
    expect(screen.getByText('1 / 4')).toBeInTheDocument();

    // Create opportunity
    fireEvent.click(screen.getByRole('button', { name: /New Opportunity/i }));
    fireEvent.change(screen.getByLabelText(/Department/i), { target: { value: 'Data Science' } });
    fireEvent.change(screen.getByLabelText(/Capacity/i), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Opportunity/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/company-manager/slots',
        expect.objectContaining({ department: 'Data Science', capacity: 3 })
      );
      expect(screen.getByText(/Opportunity "Data Science" created successfully/i)).toBeInTheDocument();
    });

    // Edit opportunity
    fireEvent.click(screen.getByRole('button', { name: 'Edit Software Engineering' }));
    fireEvent.change(screen.getByLabelText(/Capacity/i), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith(
        '/company-manager/slots/1',
        expect.objectContaining({ capacity: 6 })
      );
    });

    // Close opportunity with confirmation
    fireEvent.click(screen.getByRole('button', { name: 'Close Software Engineering' }));
    expect(screen.getByText('Close this opportunity?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close Opportunity' }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/company-manager/slots/1/close');
      expect(screen.getByText(/is now closed to new applications/i)).toBeInTheDocument();
    });
  });

  it('B1: validates capacity and stipend limits before submitting', async () => {
    renderAt('/company-manager/opportunities');

    await waitFor(() => expect(screen.getByText('Software Engineering')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /New Opportunity/i }));
    fireEvent.change(screen.getByLabelText(/Department/i), { target: { value: 'Security' } });
    fireEvent.change(screen.getByLabelText(/Capacity/i), { target: { value: '501' } });
    fireEvent.click(screen.getByLabelText(/Includes monthly stipend/i));
    fireEvent.change(screen.getByLabelText(/Stipend Amount/i), { target: { value: '10000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Opportunity/i }));

    expect(screen.getByText(/whole number between 1 and 500/i)).toBeInTheDocument();
    expect(screen.getByText(/between 0 and 9,999,999.99/i)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('B1: renders backend validation errors and sends status pagination filters', async () => {
    api.post.mockRejectedValueOnce({
      response: {
        status: 422,
        data: { message: 'The given data was invalid.', errors: { department: ['Department is already full.'] } },
      },
    });

    renderAt('/company-manager/opportunities');
    await waitFor(() => expect(screen.getByText('Software Engineering')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Filter opportunities by status/i), { target: { value: 'closed' } });
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/company-manager/slots', {
        params: { page: 1, per_page: 10, status: 'closed' },
      });
    });

    fireEvent.click(screen.getByRole('button', { name: /New Opportunity/i }));
    fireEvent.change(screen.getByLabelText(/Department/i), { target: { value: 'Security' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Opportunity/i }));
    await waitFor(() => expect(screen.getByText('Department is already full.')).toBeInTheDocument());
  });

  it('B1: shows empty state and error retry state', async () => {
    api.get.mockImplementationOnce((url) =>
      url === '/notifications' ? Promise.resolve({ data: [] }) : Promise.reject({ response: { data: { message: 'Boom' } } })
    );
    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/company-manager/slots') return Promise.reject({ response: { data: { message: 'API down' } } });
      return Promise.resolve({ data: {} });
    });

    renderAt('/company-manager/opportunities');

    await waitFor(() => {
      expect(screen.getByText('Failed to load opportunities')).toBeInTheDocument();
    });

    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/company-manager/slots') {
        return Promise.resolve({ data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } } });
      }
      return Promise.resolve({ data: {} });
    });

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText('No opportunities published yet')).toBeInTheDocument();
    });
  });

  it('B2: lists applicants, reviews details, shortlists, accepts with confirmation, and handles backend conflicts', async () => {
    api.patch
      .mockResolvedValueOnce({ data: { ...SAMPLE_APPLICANT, status: 'shortlisted' } })
      .mockRejectedValueOnce({
        response: {
          status: 422,
          data: { errors: { status: ['Attachment slot has reached its maximum capacity.'] } },
        },
      });

    renderAt('/company-manager/applicants');

    await waitFor(() => {
      expect(screen.getByText('Alice Kamau')).toBeInTheDocument();
    });

    // Review applicant
    fireEvent.click(screen.getByRole('button', { name: /Review/i }));
    await waitFor(() => expect(screen.getByText('Passionate about full-stack engineering.')).toBeInTheDocument());

    // Shortlist directly
    fireEvent.click(screen.getByRole('button', { name: /Shortlist/i }));
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/company-manager/applicants/50/status', { status: 'shortlisted' });
      expect(screen.getByText(/Application updated to "shortlisted"/i)).toBeInTheDocument();
    });

    // Accept triggers confirmation dialog, backend returns capacity error
    fireEvent.click(screen.getByRole('button', { name: /^Accept$/i }));
    expect(screen.getByText('Accept this applicant?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Accept' }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/company-manager/applicants/50/status', { status: 'accepted' });
      expect(screen.getAllByText('Attachment slot has reached its maximum capacity.').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('B2: sends combined search filters and pagination, and surfaces detail failures', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/notifications') return Promise.resolve({ data: [] });
      if (url === '/company-manager/slots') return Promise.resolve({ data: { data: [SAMPLE_SLOT], meta: { current_page: 1, last_page: 1 } } });
      if (url === '/company-manager/applicants') return Promise.resolve({ data: { data: [SAMPLE_APPLICANT], meta: { current_page: 1, last_page: 2, total: 11, from: 1, to: 10 } } });
      if (url === '/company-manager/applicants/50') return Promise.reject({ response: { data: { message: 'Applicant record unavailable' } } });
      return Promise.resolve({ data: {} });
    });

    renderAt('/company-manager/applicants');
    await waitFor(() => expect(screen.getByText('Alice Kamau')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/Filter by opportunity/i), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Filter by status/i), { target: { value: 'shortlisted' } });
    fireEvent.change(screen.getByLabelText(/Search applicants/i), { target: { value: 'Alice' } });

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/company-manager/applicants', {
      params: { page: 1, per_page: 10, status: 'shortlisted', slot_id: '1', search: 'Alice' },
    }), { timeout: 1000 });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/company-manager/applicants', {
      params: { page: 2, per_page: 10, status: 'shortlisted', slot_id: '1', search: 'Alice' },
    }));

    fireEvent.click(screen.getByRole('button', { name: /Review/i }));
    await waitFor(() => expect(screen.getByText('Applicant record unavailable')).toBeInTheDocument());
  });

  it('B3: lists placements, shows details and supervisor assignment history, and filters unassigned', async () => {
    renderAt('/company-manager/placements');

    await waitFor(() => {
      expect(screen.getByText('Alice Kamau')).toBeInTheDocument();
    });
    expect(screen.getByText('Jane Smith')).toBeInTheDocument();
    expect(screen.getByText('6 logs · 1 evals')).toBeInTheDocument();

    // Open details
    fireEvent.click(screen.getByRole('button', { name: /Details/i }));
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/company-manager/placements/90');
      expect(screen.getByText(/Academic grade: A/i)).toBeInTheDocument();
      expect(screen.getByText(/Unassigned → Jane Smith/i)).toBeInTheDocument();
      expect(screen.getByText(/Initial assignment/i)).toBeInTheDocument();
    });

    // Filter unassigned sends unassigned=1
    fireEvent.click(screen.getByLabelText(/Unassigned only/i));
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/company-manager/placements',
        expect.objectContaining({ params: expect.objectContaining({ unassigned: 1 }) })
      );
    });
  });

  it('regression: blocks company_supervisor from accessing B1-B3 routes', async () => {
    authState.role = 'company_supervisor';
    authState.user = { id: 20, name: 'Jane Smith', email: 'jane@safaricom.co.ke' };

    for (const path of [
      '/company-manager/opportunities',
      '/company-manager/applicants',
      '/company-manager/placements',
    ]) {
      const { unmount } = renderAt(path);
      await waitFor(() => {
        expect(screen.getByText('Industry Portal')).toBeInTheDocument();
      });
      unmount();
    }
  });
});
