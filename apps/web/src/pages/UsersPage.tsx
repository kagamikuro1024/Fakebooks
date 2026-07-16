import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../auth/AuthContext';
import type { AuthUser } from '../auth/auth.types';

type UserRow = AuthUser & { createdAt: string };

export const UsersPage: React.FC = () => {
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const [modal, setModal] = useState<'create' | 'status' | 'password' | null>(null);
  const [target, setTarget] = useState<UserRow | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const res = await api.get('/users');
      return res.data.data as UserRow[];
    },
  });

  const users = data ?? [];

  const createMut = useMutation({
    mutationFn: async (body: { name: string; email: string; password: string; role: string }) => {
      await api.post('/users', body);
    },
    onSuccess: async () => {
      setModal(null);
      setFormError(null);
      await qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e: any) => setFormError(e?.error?.message || 'Create failed'),
  });

  const statusMut = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      await api.patch(`/users/${id}/status`, { active });
    },
    onSuccess: async () => {
      setModal(null);
      setTarget(null);
      await qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e: any) => setFormError(e?.error?.message || 'Update failed'),
  });

  const passwordMut = useMutation({
    mutationFn: async ({ id, password }: { id: string; password: string }) => {
      await api.patch(`/users/${id}/password`, { password });
    },
    onSuccess: async () => {
      setModal(null);
      setTarget(null);
      setFormError(null);
      await qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e: any) => setFormError(e?.error?.message || 'Password update failed'),
  });

  const sorted = useMemo(() => users, [users]);

  return (
    <div className="h-full overflow-auto p-4 md:p-6 bg-fb-bg">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold text-fb-text">Users</h1>
        <button
          type="button"
          className="min-h-[44px] px-4 rounded-md bg-fb-blue text-white text-sm font-semibold"
          onClick={() => {
            setFormError(null);
            setModal('create');
          }}
        >
          Create user
        </button>
      </div>

      {isLoading && <p className="text-sm text-fb-text-muted">Loading…</p>}
      {error && (
        <p className="text-sm text-red-600" role="alert">
          Failed to load users.
        </p>
      )}

      {/* Desktop table */}
      <div className="hidden md:block bg-white border border-fb-border rounded-card shadow-fb-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-fb-hover text-left text-fb-text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((u) => (
              <tr key={u.id} className="border-t border-fb-border">
                <td className="px-4 py-3">{u.name}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">{u.role}</td>
                <td className="px-4 py-3">
                  <span className={u.active ? 'text-fb-online' : 'text-fb-text-muted'}>
                    {u.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3">{new Date(u.createdAt).toLocaleDateString()}</td>
                <td className="px-4 py-3 space-x-2">
                  <button
                    type="button"
                    className="text-fb-blue underline disabled:opacity-40"
                    disabled={u.id === me?.id && u.active}
                    title={u.id === me?.id ? 'You cannot deactivate yourself' : undefined}
                    onClick={() => {
                      setTarget(u);
                      setFormError(null);
                      setModal('status');
                    }}
                  >
                    {u.active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    className="text-fb-blue underline"
                    onClick={() => {
                      setTarget(u);
                      setFormError(null);
                      setModal('password');
                    }}
                  >
                    Reset password
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-3">
        {sorted.map((u) => (
          <div key={u.id} className="bg-white border border-fb-border rounded-card p-4 shadow-fb-card">
            <div className="font-semibold">{u.name}</div>
            <div className="text-sm text-fb-text-muted">{u.email}</div>
            <div className="text-sm mt-1">
              {u.role} · {u.active ? 'Active' : 'Inactive'}
            </div>
            <div className="flex gap-3 mt-3">
              <button
                type="button"
                className="min-h-[44px] text-fb-blue underline disabled:opacity-40"
                disabled={u.id === me?.id && u.active}
                onClick={() => {
                  setTarget(u);
                  setFormError(null);
                  setModal('status');
                }}
              >
                {u.active ? 'Deactivate' : 'Activate'}
              </button>
              <button
                type="button"
                className="min-h-[44px] text-fb-blue underline"
                onClick={() => {
                  setTarget(u);
                  setFormError(null);
                  setModal('password');
                }}
              >
                Reset password
              </button>
            </div>
          </div>
        ))}
      </div>

      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(15,23,42,0.5)', backdropFilter: 'blur(6px)' }}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-card shadow-fb-card w-full max-w-md p-5 border border-fb-border">
            {modal === 'create' && (
              <CreateForm
                error={formError}
                busy={createMut.isPending}
                onCancel={() => setModal(null)}
                onSubmit={(body) => createMut.mutate(body)}
              />
            )}
            {modal === 'status' && target && (
              <div>
                <h2 className="text-lg font-semibold mb-2">
                  {target.active ? 'Deactivate user?' : 'Activate user?'}
                </h2>
                <p className="text-sm text-fb-text-muted mb-4">
                  {target.active
                    ? `Deactivating ${target.email} ends all active sessions immediately.`
                    : `Activate ${target.email}?`}
                </p>
                {formError && <p className="text-sm text-red-600 mb-2">{formError}</p>}
                <div className="flex justify-end gap-2">
                  <button type="button" className="min-h-[44px] px-3" onClick={() => setModal(null)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="min-h-[44px] px-4 rounded-md bg-fb-blue text-white"
                    disabled={statusMut.isPending || (target.id === me?.id && target.active)}
                    onClick={() => statusMut.mutate({ id: target.id, active: !target.active })}
                  >
                    Confirm
                  </button>
                </div>
              </div>
            )}
            {modal === 'password' && target && (
              <PasswordForm
                email={target.email}
                error={formError}
                busy={passwordMut.isPending}
                onCancel={() => setModal(null)}
                onSubmit={(password) => passwordMut.mutate({ id: target.id, password })}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

function CreateForm({
  error,
  busy,
  onCancel,
  onSubmit,
}: {
  error: string | null;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (b: { name: string; email: string; password: string; role: string }) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('STAFF');
  const [localError, setLocalError] = useState<string | null>(null);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (password.length < 12) {
          setLocalError('Password must be at least 12 characters.');
          return;
        }
        setLocalError(null);
        onSubmit({ name, email: email.trim().toLowerCase(), password, role });
      }}
      className="space-y-3"
    >
      <h2 className="text-lg font-semibold">Create user</h2>
      <label className="block text-sm">
        Name
        <input className="mt-1 w-full min-h-[44px] border border-fb-border rounded-md px-3" value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <label className="block text-sm">
        Email
        <input type="email" className="mt-1 w-full min-h-[44px] border border-fb-border rounded-md px-3" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="block text-sm">
        Role
        <select className="mt-1 w-full min-h-[44px] border border-fb-border rounded-md px-3" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="STAFF">STAFF</option>
          <option value="ADMIN">ADMIN</option>
        </select>
      </label>
      <label className="block text-sm">
        Temporary password
        <input type="password" className="mt-1 w-full min-h-[44px] border border-fb-border rounded-md px-3" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} />
      </label>
      {(localError || error) && <p className="text-sm text-red-600">{localError || error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="min-h-[44px] px-3" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className="min-h-[44px] px-4 rounded-md bg-fb-blue text-white disabled:opacity-60">
          {busy ? 'Creating…' : 'Create'}
        </button>
      </div>
    </form>
  );
}

function PasswordForm({
  email,
  error,
  busy,
  onCancel,
  onSubmit,
}: {
  email: string;
  error: string | null;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (password: string) => void;
}) {
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (password.length < 12) {
          setLocalError('Password must be at least 12 characters.');
          return;
        }
        setLocalError(null);
        onSubmit(password);
        setPassword('');
      }}
      className="space-y-3"
    >
      <h2 className="text-lg font-semibold">Reset password</h2>
      <p className="text-sm text-fb-text-muted">
        New temporary password for {email}. All of their sessions will end.
      </p>
      <label className="block text-sm">
        New password
        <input
          type="password"
          className="mt-1 w-full min-h-[44px] border border-fb-border rounded-md px-3"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={12}
        />
      </label>
      {(localError || error) && <p className="text-sm text-red-600">{localError || error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="min-h-[44px] px-3" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className="min-h-[44px] px-4 rounded-md bg-fb-blue text-white disabled:opacity-60">
          {busy ? 'Saving…' : 'Replace password'}
        </button>
      </div>
    </form>
  );
}

export default UsersPage;
