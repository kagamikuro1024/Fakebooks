import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../../index';
import { env } from '../../config/env';

describe('cors', () => {
  const app = createApp();

  it('allows configured origin with credentials', async () => {
    const res = await request(app).get('/api/health').set('Origin', env.WEB_ORIGIN);
    expect(res.headers['access-control-allow-origin']).toBe(env.WEB_ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('rejects untrusted origin', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows local development origin default', async () => {
    expect(env.WEB_ORIGIN).toMatch(/^http:\/\/localhost:5173$/);
  });
});
