/**
 * Opening Nhịp offline more than an hour after the last visit: the access token has expired and
 * supabase-js cannot refresh it without a network, so `getSession()` answers "no session" even
 * though the session is still saved (it is refreshed automatically once the network is back).
 * Showing the sign-in screen then would make offline use impossible, so keep the saved session:
 * the app shows its cached data and queues changes until the token is refreshed.
 */
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';

export function sessionAfterRestore(result: { session: Session | null; error: unknown }, stored: unknown): Session | null {
  if (result.session) return result.session;
  if (!isAuthRetryableFetchError(result.error)) return null;
  const s = stored as Partial<Session> | null;
  return s && typeof s.refresh_token === 'string' && typeof s.user?.id === 'string' ? (s as Session) : null;
}
