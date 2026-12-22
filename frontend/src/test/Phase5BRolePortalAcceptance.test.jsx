import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import api from '../axios';

const authState = {
  user: { id: 1, name: 'Acceptance Tester', email: 'tester@example.test' },
  role: 'student',
  roles: ['student'],
  context: 'Acceptance Tester',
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

describe('Phase 5B: role portal acceptance routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: {} });
    api.post.mockResolvedValue({ data: {} });
    authState.user = { id: 1, name: 'Acceptance Tester', email: 'tester@example.test' };
    authState.roles = [authState.role];
    authState.context = 'Acceptance Tester';
    authState.loading = false;
  });

  it('allows a student into the student portal', async () => {
    authState.role = 'student';
    authState.roles = ['student'];
    render(<MemoryRouter initialEntries={['/student']}><App /></MemoryRouter>);
    expect(await screen.findByText('Student Portal')).toBeInTheDocument();
  });

  it('redirects a student away from the institution portal to the student portal', async () => {
    authState.role = 'student';
    authState.roles = ['student'];
    render(<MemoryRouter initialEntries={['/institution']}><App /></MemoryRouter>);
    expect(await screen.findByText('Student Portal')).toBeInTheDocument();
    expect(screen.queryByText('Institutional Portal')).not.toBeInTheDocument();
  });

  it('allows an institution administrator into the institution portal', async () => {
    authState.role = 'institution_admin';
    authState.roles = ['institution_admin'];
    render(<MemoryRouter initialEntries={['/institution']}><App /></MemoryRouter>);
    expect(await screen.findByText('Institutional Portal')).toBeInTheDocument();
  });

  it('redirects an institution administrator away from super-admin routes', async () => {
    authState.role = 'institution_admin';
    authState.roles = ['institution_admin'];
    render(<MemoryRouter initialEntries={['/superadmin']}><App /></MemoryRouter>);
    expect(await screen.findByText('Institutional Portal')).toBeInTheDocument();
    expect(screen.queryByText('Super Admin Portal')).not.toBeInTheDocument();
  });

  it('allows only a super administrator into the super-admin portal', async () => {
    authState.role = 'super_admin';
    authState.roles = ['super_admin'];
    render(<MemoryRouter initialEntries={['/superadmin']}><App /></MemoryRouter>);
    expect(await screen.findByText('Super Admin Portal')).toBeInTheDocument();
  });

  it('keeps company manager and company supervisor portals distinct', async () => {
    authState.role = 'company_supervisor';
    authState.roles = ['company_supervisor'];
    render(<MemoryRouter initialEntries={['/company-manager']}><App /></MemoryRouter>);
    await waitFor(() => expect(screen.queryByText('Company Manager Portal')).not.toBeInTheDocument());
    expect(screen.queryByText('Company Supervisor Portal')).not.toBeInTheDocument();
  });
});
