import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UsersPage } from './UsersPage';

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
}));
const auth = vi.hoisted(() => ({ current: {} as any }));

vi.mock('../lib/api', () => ({ api: apiMock }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth.current }));

const rows = [
  { id: 'admin', name: 'Admin Shop', email: 'admin@example.com', role: 'ADMIN', active: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'staff', name: 'Staff One', email: 'staff@example.com', role: 'STAFF', active: false, createdAt: '2026-01-02T00:00:00.000Z' },
];

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <UsersPage />
    </QueryClientProvider>,
  );
}

describe('UsersPage', () => {
  beforeEach(() => {
    apiMock.get.mockReset().mockResolvedValue({ data: { data: rows } });
    apiMock.post.mockReset().mockResolvedValue({ data: { data: rows[1] } });
    apiMock.patch.mockReset().mockResolvedValue({ data: { data: rows[1] } });
    auth.current = { user: rows[0] };
  });

  it('lists safe users with roles/status and handles load failure', async () => {
    renderPage();

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect((await screen.findAllByText('Admin Shop'))[0]).toBeInTheDocument();
    expect(screen.getAllByText('ADMIN')[0]).toBeInTheDocument();
    expect(screen.getAllByText('Inactive')[0]).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getAllByText('staff@example.com')[0]).toBeInTheDocument();

    apiMock.get.mockRejectedValueOnce({ error: { message: 'nope' } });
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(/failed to load users/i);
  });

  it('creates with normalized email and refreshes', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click((await screen.findAllByRole('button', { name: /create user/i }))[0]);
    await user.type(screen.getByLabelText(/^name/i), 'New Staff');
    await user.type(screen.getByLabelText(/^email/i), ' New@Example.COM ');
    await user.selectOptions(screen.getByLabelText(/^role/i), 'ADMIN');
    await user.type(screen.getByLabelText(/temporary password/i), 'long-enough-pass');
    await user.click(screen.getByRole('button', { name: /^create$/i }));

    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith('/users', {
      name: 'New Staff',
      email: 'new@example.com',
      password: 'long-enough-pass',
      role: 'ADMIN',
    }));
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledTimes(2));
  });

  it('validates create password locally', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click((await screen.findAllByRole('button', { name: /create user/i }))[0]);
    await user.type(screen.getByLabelText(/temporary password/i), 'short');
    await user.click(screen.getByRole('button', { name: /^create$/i }));

    expect(screen.getByText(/at least 12/i)).toBeInTheDocument();
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it('activates/deactivates and disables self-deactivation', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByTitle(/cannot deactivate yourself/i)).toBeDisabled();
    await user.click(screen.getAllByRole('button', { name: /^activate$/i })[0]);
    expect(screen.getByRole('dialog')).toHaveTextContent(/activate user/i);
    await user.click(screen.getByRole('button', { name: /confirm/i }));

    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith('/users/staff/status', { active: true }));
  });

  it('replaces password after confirmation text and clears plaintext', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click((await screen.findAllByRole('button', { name: /reset password/i }))[0]);
    expect(screen.getByText(/all of their sessions will end/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/new password/i), 'brand-new-pass1');
    await user.click(screen.getByRole('button', { name: /replace password/i }));

    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith('/users/admin/password', { password: 'brand-new-pass1' }));
    expect(screen.queryByDisplayValue('brand-new-pass1')).toBeNull();
  });
});
