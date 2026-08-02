import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api, resolveApiBaseUrl, setSessionExpiredHandler } from './api';

describe('api client', () => {
  beforeEach(() => setSessionExpiredHandler(null));

  it('sends credentials', () => {
    expect(api.defaults.withCredentials).toBe(true);
  });

  it('uses same-origin API when a localhost build is opened remotely', () => {
    expect(resolveApiBaseUrl('http://localhost:4000/api', '54.169.247.236')).toBe('/api');
    expect(resolveApiBaseUrl('http://localhost:4000/api', 'localhost')).toBe('http://localhost:4000/api');
  });

  it('signals session expiry for protected 401s only', async () => {
    const handler = vi.fn();
    setSessionExpiredHandler(handler);
    const reject401 = (config: any) =>
      Promise.reject({
        config,
        response: {
          status: 401,
          data: { success: false, error: { code: 'UNAUTHENTICATED', message: 'expired' } },
        },
      });

    await expect(api.get('/products', { adapter: reject401 })).rejects.toMatchObject({
      error: { code: 'UNAUTHENTICATED' },
    });
    expect(handler).toHaveBeenCalledOnce();

    await expect(api.post('/auth/login', {}, { adapter: reject401 })).rejects.toMatchObject({
      error: { code: 'UNAUTHENTICATED' },
    });
    expect(handler).toHaveBeenCalledOnce();
  });
});
