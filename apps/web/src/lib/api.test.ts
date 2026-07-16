import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api, setSessionExpiredHandler } from './api';

describe('api client', () => {
  beforeEach(() => setSessionExpiredHandler(null));

  it('sends credentials', () => {
    expect(api.defaults.withCredentials).toBe(true);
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
