import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import RoleRouteGuard from '../components/RoleRouteGuard';
import api from '../axios';

vi.mock('../axios', () => ({ default: { get: vi.fn() } }));

describe('Company portal role routing', () => {
  beforeEach(() => {
    window.sessionStorage.setItem('indutrack.authenticated', '1');
  });
  it.each([
    ['company', '/company/applicants', 'Manager'],
    ['company_supervisor', '/company', 'Supervisor'],
    ['company_supervisor', '/company-manager/reports', 'Supervisor'],
    ['student', '/company', 'Student'],
    ['institution_admin', '/company-manager', 'Institution'],
  ])('%s visiting %s reaches the correct portal', async (role, path, expected) => {
    api.get.mockResolvedValue({ data: { user: { id: 1, name: 'User' }, role } });
    render(<AuthProvider><MemoryRouter initialEntries={[path]}><Routes>
      <Route path="/company/*" element={<RoleRouteGuard allowedRoles={['company_supervisor']}>Supervisor</RoleRouteGuard>} />
      <Route path="/company-manager/*" element={<RoleRouteGuard allowedRoles={['company']}>Manager</RoleRouteGuard>} />
      <Route path="/student" element={<>Student</>} />
      <Route path="/institution" element={<>Institution</>} />
      <Route path="/login" element={<>Login</>} />
    </Routes></MemoryRouter></AuthProvider>);
    await waitFor(() => expect(screen.getByText(expected)).toBeInTheDocument());
  });
});
