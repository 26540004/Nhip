/** Offline start with an expired token keeps the saved session instead of signing out. */
import { AuthApiError, AuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { sessionAfterRestore } from '../features/auth/offlineSession';

const saved = { access_token: 'x', refresh_token: 'r', expires_at: 1, user: { id: 'u1' } } as unknown as Session;

describe('sessionAfterRestore', () => {
  it('keeps the session supabase-js returned', () => {
    expect(sessionAfterRestore({ session: saved, error: null }, null)).toBe(saved);
  });
  it('offline (refresh failed for lack of network): uses the saved session', () => {
    const offline = new AuthRetryableFetchError('Failed to fetch', 0);
    expect(sessionAfterRestore({ session: null, error: offline }, saved)).toBe(saved);
  });
  it('a real auth failure (revoked token) or nothing saved still signs out', () => {
    const revoked = new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found');
    expect(sessionAfterRestore({ session: null, error: revoked }, saved)).toBeNull();
    expect(sessionAfterRestore({ session: null, error: new AuthRetryableFetchError('x', 0) }, null)).toBeNull();
    expect(sessionAfterRestore({ session: null, error: new AuthRetryableFetchError('x', 0) }, { refresh_token: 'r' })).toBeNull();
    expect(sessionAfterRestore({ session: null, error: null }, saved)).toBeNull();
  });
});
