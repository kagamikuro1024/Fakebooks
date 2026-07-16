import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LoginPage } from './LoginPage';

const auth = vi.hoisted(() => ({ current: {} as any }));

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => auth.current,
}));

describe('LoginPage', () => {
  beforeEach(() => {
    auth.current = {
      login: vi.fn().mockResolvedValue(undefined),
      sessionExpired: false,
      clearSessionExpired: vi.fn(),
    };
  });

  function renderPage(initialEntries: any[] = ['/login']) {
    return render(
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/products" element={<div>products-page</div>} />
          <Route path="/logs" element={<div>logs-page</div>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('renders labeled fields and only requires login password presence', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).not.toHaveAttribute('minlength');
  });

  it('validates empty/malformed input and toggles password visibility', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email/i), 'bad-email');
    await user.type(screen.getByLabelText(/^password$/i), 'short');
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByText(/enter a valid email/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute('type', 'text');
  });

  it('submits, redirects to original destination, and shows auth errors', async () => {
    const user = userEvent.setup();
    renderPage([{ pathname: '/login', state: { from: '/logs' } }]);

    await user.type(screen.getByLabelText(/email/i), 'staff@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'short');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => expect(auth.current.login).toHaveBeenCalledWith('staff@example.com', 'short'));
    expect(await screen.findByText('logs-page')).toBeInTheDocument();

    auth.current.login = vi.fn().mockRejectedValue({ error: { message: 'Invalid email or password.' } });
    renderPage();
    await user.type(screen.getByLabelText(/email/i), 'staff@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'wrong');
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid email or password/i);
  });

  it('shows session-expired notice', () => {
    auth.current.sessionExpired = true;
    renderPage();

    expect(screen.getByRole('alert')).toHaveTextContent(/session expired/i);
  });
});
