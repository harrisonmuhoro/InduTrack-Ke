import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import api, { apiOrigin } from '../axios';

vi.mock('../axios', () => ({
  apiOrigin: 'https://api.example.test',
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe('Supervisor invitation acceptance', () => {
  beforeEach(() => vi.clearAllMocks());

  it('accepts a valid invitation and does not expose the token after submission', async () => {
    api.post.mockResolvedValueOnce({ data: { message: 'Invitation accepted.' } });

    render(
      <MemoryRouter initialEntries={['/supervisor/accept-invitation?token=secret-token']}>
        <App />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass#2026' } });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), { target: { value: 'StrongPass#2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Accept invitation/i }));

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/sanctum/csrf-cookie', { baseURL: apiOrigin });
      expect(api.post).toHaveBeenCalledWith('/auth/supervisor-invitations/accept', {
        token: 'secret-token',
        name: null,
        password: 'StrongPass#2026',
        password_confirmation: 'StrongPass#2026',
      });
      expect(screen.getByText('Invitation accepted')).toBeInTheDocument();
    });
    expect(screen.queryByText('secret-token')).not.toBeInTheDocument();
  });

  it('renders backend expiry errors', async () => {
    api.post.mockRejectedValueOnce({
      response: { data: { message: 'This invitation is invalid, expired, or has already been used.' } },
    });

    render(
      <MemoryRouter initialEntries={['/supervisor/accept-invitation?token=expired-token']}>
        <App />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass#2026' } });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), { target: { value: 'StrongPass#2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Accept invitation/i }));

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/sanctum/csrf-cookie', { baseURL: apiOrigin });
      expect(screen.getByText(/invalid, expired, or has already been used/i)).toBeInTheDocument();
    });
  });
});
