import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from './AppShell';

const auth = vi.hoisted(() => ({ current: {} as any }));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => auth.current,
}));

function renderShell() {
  return render(
    <MemoryRouter initialEntries={['/products']}>
      <AppShell>
        <div>content</div>
      </AppShell>
    </MemoryRouter>,
  );
}

describe('AppShell', () => {
  beforeEach(() => {
    auth.current = {
      user: { id: '1', name: 'Admin Shop', email: 'a@example.com', role: 'ADMIN', active: true },
      logout: vi.fn().mockResolvedValue(undefined),
    };
  });

  it('shows current identity and admin Users nav', () => {
    renderShell();

    expect(screen.getByText('Admin Shop')).toBeInTheDocument();
    expect(screen.getByText('ADMIN')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /users/i })).toBeInTheDocument();
  });

  it('hides Users nav for staff and logs out', async () => {
    auth.current.user = { id: '2', name: 'Staff One', email: 's@example.com', role: 'STAFF', active: true };
    const user = userEvent.setup();
    renderShell();

    expect(screen.queryByRole('link', { name: /users/i })).toBeNull();
    await user.click(screen.getByRole('button', { name: /log out/i }));
    expect(auth.current.logout).toHaveBeenCalledOnce();
  });
});
