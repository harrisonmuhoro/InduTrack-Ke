import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render } from '@testing-library/react';
import { AuthProvider } from '../context/AuthContext';
import api from '../axios';

vi.mock('../axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('authentication bootstrap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('does not call the protected profile endpoint before login', async () => {
    render(
      <AuthProvider>
        <div>Public page</div>
      </AuthProvider>
    );

    expect(api.get).not.toHaveBeenCalled();
  });
});
