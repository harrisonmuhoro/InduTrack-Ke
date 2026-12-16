import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import RoleRouteGuard from '../components/RoleRouteGuard';
import api from '../axios';

vi.mock('../axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}));

describe('Mixed-role activation enforcement with real AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects to /login when backend rejects mixed-role session /profile with HTTP 403', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/profile') {
        return Promise.reject({
          response: {
            status: 403,
            data: { message: 'Account is inactive or unavailable. Please contact your administrator.' },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/company-manager']}>
          <Routes>
            <Route path="/login" element={<div>Login Screen</div>} />
            <Route
              path="/company-manager"
              element={
                <RoleRouteGuard allowedRoles={['company']}>
                  <div>Company Manager Portal</div>
                </RoleRouteGuard>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Login Screen')).toBeInTheDocument();
    });
    expect(screen.queryByText('Company Manager Portal')).not.toBeInTheDocument();
  });
});
