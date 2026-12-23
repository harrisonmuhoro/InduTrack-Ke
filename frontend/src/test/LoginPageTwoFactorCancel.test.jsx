import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from '../pages/LoginPage';
import api from '../axios';

const { login } = vi.hoisted(() => ({ login: vi.fn() }));

vi.mock('../axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
  apiOrigin: 'http://localhost:8000',
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ login }),
}));

describe('LoginPage two-factor cancellation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({});
    api.post.mockImplementation((url) => {
      if (url === '/auth/login') {
        return Promise.resolve({
          data: { '2fa_required': true, setup_required: true },
        });
      }
      if (url === '/auth/2fa/setup') {
        return Promise.resolve({
          data: { qr_code_svg: '<svg></svg>', secret: 'TEST-SECRET' },
        });
      }
      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
  });

  it('returns to sign-in and clears pending 2FA setup when cancelled', async () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'student@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    });
    fireEvent.submit(screen.getByLabelText('Password').closest('form'));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Two-Factor Authentication' })).toBeInTheDocument();
      expect(screen.getByText('TEST-SECRET')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Enter OTP')).not.toBeInTheDocument();
    expect(screen.queryByText('TEST-SECRET')).not.toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });
});
