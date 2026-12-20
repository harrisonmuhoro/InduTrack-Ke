import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import App from '../App';
import api from '../axios';

vi.mock('../axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../pages/company/CompanyLayout', () => ({ default: () => <div>Industry Supervisor Portal</div> }));
vi.mock('../pages/company/CompanyOverview', () => ({ default: () => <div>Supervisor Dashboard</div> }));
vi.mock('../pages/company/CompanyEvaluationForm', () => ({ default: () => <div>Supervisor Evaluations</div> }));
vi.mock('../pages/company-manager/CompanyManagerLayout', () => ({ default: () => <div>Company Manager Portal</div> }));
vi.mock('../pages/company-manager/CompanyManagerDashboard', () => ({ default: () => <div>Manager Dashboard</div> }));
vi.mock('../pages/company-manager/CompanyManagerProfile', () => ({ default: () => <div>Manager Profile</div> }));
vi.mock('../pages/company-manager/CompanyManagerOpportunities', () => ({ default: () => <div>Manager Opportunities</div> }));
vi.mock('../pages/company-manager/CompanyManagerApplicants', () => ({ default: () => <div>Manager Applicants</div> }));
vi.mock('../pages/company-manager/CompanyManagerPlacements', () => ({ default: () => <div>Manager Placements</div> }));
vi.mock('../pages/company-manager/CompanyManagerSupervisors', () => ({ default: () => <div>Manager Supervisors</div> }));
vi.mock('../pages/company-manager/CompanyManagerAssignments', () => ({ default: () => <div>Manager Assignments</div> }));
vi.mock('../pages/company-manager/CompanyManagerReports', () => ({ default: () => <div>Manager Reports</div> }));
vi.mock('../pages/student/StudentLayout', () => ({ default: () => <div>Student Portal</div> }));
vi.mock('../pages/student/StudentOverview', () => ({ default: () => <div>Student Dashboard</div> }));
vi.mock('../pages/institution/InstitutionLayout', () => ({ default: () => <div>Institution Portal</div> }));
vi.mock('../pages/institution/InstitutionOverview', () => ({ default: () => <div>Institution Dashboard</div> }));
vi.mock('../pages/superadmin/SuperAdminLayout', () => ({ default: () => <div>Administrative Portal</div> }));
vi.mock('../pages/superadmin/OverviewPage', () => ({ default: () => <div>Admin Dashboard</div> }));

function renderApplication(path) {
  return render(<AuthProvider><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></AuthProvider>);
}

describe('actual App.jsx company portal routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('indutrack.authenticated', '1');
    api.get.mockResolvedValue({ data: { user: { id: 1, name: 'User' }, role: 'company' } });
  });

  it('redirects a company manager from /company to the manager portal', async () => {
    renderApplication('/company');
    expect(await screen.findByText('Company Manager Portal')).toBeInTheDocument();
    expect(screen.queryByText('Industry Supervisor Portal')).not.toBeInTheDocument();
  });

  it('renders the manager portal on direct navigation and refresh-equivalent bootstrap', async () => {
    renderApplication('/company-manager/reports');
    expect(await screen.findByText('Company Manager Portal')).toBeInTheDocument();
    expect(screen.queryByText('Industry Supervisor Portal')).not.toBeInTheDocument();
  });

  it('allows a company supervisor into the legacy portal', async () => {
    api.get.mockResolvedValue({ data: { user: { id: 2, name: 'Supervisor' }, role: 'company_supervisor' } });
    renderApplication('/company');
    expect(await screen.findByText('Industry Supervisor Portal')).toBeInTheDocument();
  });

  it('redirects a supervisor away from manager routes', async () => {
    api.get.mockResolvedValue({ data: { user: { id: 2, name: 'Supervisor' }, role: 'company_supervisor' } });
    renderApplication('/company-manager');
    await waitFor(() => expect(screen.getAllByText('Industry Supervisor Portal').length).toBeGreaterThan(0));
  });

  it('allows a valid mixed-role account into both corresponding portals', async () => {
    api.get.mockResolvedValue({ data: { user: { id: 4, name: 'Mixed' }, role: 'company', roles: ['company', 'company_supervisor'] } });
    renderApplication('/company');
    expect(await screen.findByText('Industry Supervisor Portal')).toBeInTheDocument();
  });

  it('allows the same valid mixed-role account into the manager portal', async () => {
    api.get.mockResolvedValue({ data: { user: { id: 4, name: 'Mixed' }, role: 'company', roles: ['company', 'company_supervisor'] } });
    renderApplication('/company-manager');
    expect(await screen.findByText('Company Manager Portal')).toBeInTheDocument();
  });

  it.each([
    ['student', '/company', 'Student Portal'],
    ['institution_admin', '/company-manager', 'Institution Portal'],
    ['super_admin', '/company-manager', 'Administrative Portal'],
  ])('preserves the existing home redirect for %s', async (role, path, expected) => {
    api.get.mockResolvedValue({ data: { user: { id: 3, name: 'User' }, role } });
    renderApplication(path);
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });

  it('preserves the super-admin weekly-log portal workflow', async () => {
    api.get.mockResolvedValue({ data: { user: { id: 9, name: 'Administrator' }, role: 'super_admin' } });
    renderApplication('/company');
    expect(await screen.findByText('Industry Supervisor Portal')).toBeInTheDocument();
  });

  it('does not flash protected portal content while authentication bootstraps', async () => {
    let resolveProfile;
    api.get.mockReturnValue(new Promise(resolve => { resolveProfile = resolve; }));
    renderApplication('/company-manager');
    expect(screen.getByText('Verifying session...')).toBeInTheDocument();
    expect(screen.queryByText('Company Manager Portal')).not.toBeInTheDocument();
    resolveProfile({ data: { user: { id: 1 }, role: 'company' } });
    expect(await screen.findByText('Company Manager Portal')).toBeInTheDocument();
  });

  it('returns to login after an expired or failed profile request', async () => {
    api.get.mockRejectedValue({ response: { status: 401 } });
    renderApplication('/company-manager');
    await waitFor(() => expect(screen.getAllByText('Sign In').length).toBeGreaterThan(0));
    expect(screen.queryByText('Company Manager Portal')).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem('indutrack.authenticated')).toBeNull();
  });
});
