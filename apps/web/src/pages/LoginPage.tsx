import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import type { ApiErrorBody } from '../auth/auth.types';

export const LoginPage: React.FC = () => {
  const { login, sessionExpired, clearSessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/products';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const validate = () => {
    const next: { email?: string; password?: string } = {};
    if (!email.trim()) next.email = 'Email is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Enter a valid email.';
    if (!password) next.password = 'Password is required.';
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    clearSessionExpired();
    if (!validate()) return;
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      const body = err as ApiErrorBody;
      setError(body?.error?.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-fb-bg flex flex-col lg:flex-row">
      <section className="hidden lg:flex flex-1 items-center justify-center bg-gradient-to-br from-[#1877F2] to-[#0d5bbd] text-white p-12">
        <div className="max-w-md">
          <div className="text-4xl font-bold tracking-tight mb-3">fakebook</div>
          <p className="text-lg text-white/90">
            Customer-operations workspace for staff. Sign in to manage products, conversations, and AI sales.
          </p>
        </div>
      </section>

      <section className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md bg-white rounded-card shadow-fb-card border border-fb-border p-6 sm:p-8">
          <div className="lg:hidden mb-6 text-center">
            <div className="text-fb-blue font-bold text-3xl tracking-tight">fakebook</div>
            <p className="text-sm text-fb-text-muted mt-1">AI Sales operations</p>
          </div>

          <h1 className="text-xl font-semibold text-fb-text mb-1">Sign in</h1>
          <p className="text-sm text-fb-text-muted mb-6">Use your staff email and password.</p>

          {(sessionExpired || error) && (
            <div
              role="alert"
              aria-live="polite"
              className="mb-4 rounded-md bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2"
            >
              {sessionExpired
                ? 'Your session expired. Please sign in again.'
                : error}
            </div>
          )}

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-fb-text mb-1">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] rounded-md border border-fb-border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                aria-invalid={!!fieldErrors.email}
                aria-describedby={fieldErrors.email ? 'email-error' : undefined}
              />
              {fieldErrors.email && (
                <p id="email-error" className="mt-1 text-xs text-red-600">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-fb-text mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-md border border-fb-border px-3 pr-12 text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                  aria-invalid={!!fieldErrors.password}
                  aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-fb-text-muted hover:text-fb-text"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {fieldErrors.password && (
                <p id="password-error" className="mt-1 text-xs text-red-600">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-md bg-fb-blue text-white font-semibold text-sm hover:bg-[#166FE5] disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-fb-blue"
            >
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
};

export default LoginPage;
