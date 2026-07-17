import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { RequireAuth } from './RequireAuth';
import { RequireAdmin } from './RequireAdmin';
import { PublicOnlyRoute } from './PublicOnlyRoute';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
  setSessionExpiredHandler: vi.fn(),
}));

import { api } from '../lib/api';

const admin = { id: '1', name: 'Admin Shop', email: 'a@ex.com', role: 'ADMIN' as const, active: true };
const staff = { id: '2', name: 'Staff One', email: 's@ex.com', role: 'STAFF' as const, active: true };

function wrap(ui: React.ReactNode, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  );
}

describe('AuthContext + guards', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset();
    vi.mocked(api.post).mockReset();
  });

  it('loading then protected content', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: admin } });
    wrap(
      <RequireAuth>
        <div>secret</div>
      </RequireAuth>,
    );
    expect(screen.queryByText('secret')).toBeNull();
    await waitFor(() => expect(screen.getByText('secret')).toBeInTheDocument());
  });

  it('anonymous → /login', async () => {
    vi.mocked(api.get).mockRejectedValue({ error: { code: 'UNAUTHENTICATED' } });
    wrap(
      <Routes>
        <Route path="/login" element={<div>login-page</div>} />
        <Route
          path="/"
          element={
            <RequireAuth>
              <div>secret</div>
            </RequireAuth>
          }
        />
      </Routes>,
    );
    await waitFor(() => expect(screen.getByText('login-page')).toBeInTheDocument());
  });

  it('authed user on /login → /products', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: admin } });
    wrap(
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <div>login-page</div>
            </PublicOnlyRoute>
          }
        />
        <Route path="/products" element={<div>products</div>} />
      </Routes>,
      '/login',
    );
    await waitFor(() => expect(screen.getByText('products')).toBeInTheDocument());
  });

  it('staff blocked from /users', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: staff } });
    wrap(
      <Routes>
        <Route path="/products" element={<div>products</div>} />
        <Route
          path="/users"
          element={
            <RequireAuth>
              <RequireAdmin>
                <div>users-page</div>
              </RequireAdmin>
            </RequireAuth>
          }
        />
      </Routes>,
      '/users',
    );
    await waitFor(() => expect(screen.getByText('products')).toBeInTheDocument());
  });

  it('admin sees /users', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: admin } });
    wrap(
      <RequireAuth>
        <RequireAdmin>
          <div>users-page</div>
        </RequireAdmin>
      </RequireAuth>,
    );
    await waitFor(() => expect(screen.getByText('users-page')).toBeInTheDocument());
  });

  it('login + logout; no storage of credentials', async () => {
    vi.mocked(api.get).mockRejectedValueOnce({ error: { code: 'UNAUTHENTICATED' } });
    vi.mocked(api.post).mockImplementation(async (url: string) => {
      if (url === '/auth/login') return { data: { data: admin } };
      return {};
    });

    function Probe() {
      const { user, login, logout, loading } = useAuth();
      if (loading) return <div>loading</div>;
      return (
        <div>
          <div>{user ? user.name : 'anon'}</div>
          <button type="button" onClick={() => login('a@ex.com', 'long-enough-pass')}>
            do-login
          </button>
          <button type="button" onClick={() => logout()}>
            do-logout
          </button>
        </div>
      );
    }

    wrap(<Probe />);
    await waitFor(() => expect(screen.getByText('anon')).toBeInTheDocument());
    await userEvent.click(screen.getByText('do-login'));
    await waitFor(() => expect(screen.getByText('Admin Shop')).toBeInTheDocument());
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    await userEvent.click(screen.getByText('do-logout'));
    await waitFor(() => expect(screen.getByText('anon')).toBeInTheDocument());
  });
});
