import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SupervisorInvitationAcceptance from '../pages/SupervisorInvitationAcceptance';
import api, { apiOrigin } from '../axios';

vi.mock('../axios', () => ({
  apiOrigin: 'https://api.example.test',
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('browser authentication session contract', () => {
  it('initializes CSRF before accepting a supervisor invitation', async () => {
    api.get.mockResolvedValueOnce({});
    api.post.mockResolvedValueOnce({ data: { message: 'Invitation accepted.' } });

    render(
      <MemoryRouter initialEntries={['/supervisor/accept-invitation?token=test-token']}>
        <SupervisorInvitationAcceptance />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass#2026' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'StrongPass#2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Accept invitation' }));

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/sanctum/csrf-cookie', { baseURL: apiOrigin });
      expect(api.post).toHaveBeenCalledWith('/auth/supervisor-invitations/accept', {
        token: 'test-token',
        name: null,
        password: 'StrongPass#2026',
        password_confirmation: 'StrongPass#2026',
      });
      expect(screen.getByText('Invitation accepted')).toBeInTheDocument();
    });
  });
});
