/**
 * A failed web sign-in comes back from Supabase as a redirect with the error in the query and
 * the hash (?error=…&error_code=…&error_description=…). supabase-js drops that error silently,
 * so without this the sign-in screen just reappears with no explanation.
 * Pure functions: no window access here, so they run in tests and during the static export.
 */

export interface OAuthRedirectError {
  /** OAuth error type: access_denied, server_error, … */
  error: string | null;
  /** Supabase error code: signup_disabled, unexpected_failure, … */
  code: string | null;
  description: string;
}

const ERROR_KEYS = ['error', 'error_code', 'error_description'] as const;

function splitHash(hash: string): URLSearchParams {
  return new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
}

export function oauthErrorFromUrl(href: string): OAuthRedirectError | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const query = url.searchParams;
  const hash = splitHash(url.hash);
  const get = (key: (typeof ERROR_KEYS)[number]): string | null => query.get(key) || hash.get(key) || null;
  const error = get('error');
  const code = get('error_code');
  const description = get('error_description');
  if (!error && !code && !description) return null;
  return { error, code, description: description ?? '' };
}

/** ApiError code shown on the sign-in screen (Vietnamese text in vi.errors). The raw description is never shown. */
export function oauthErrorCode(e: OAuthRedirectError): 'auth_signup_disabled' | 'auth_cancelled' | 'auth_server' | 'auth_failed' {
  if (e.code === 'signup_disabled' || /signups? not allowed/i.test(e.description)) return 'auth_signup_disabled';
  // The user closed Google's consent screen: the provider's own error, without a Supabase code.
  if (e.error === 'access_denied' && !e.code) return 'auth_cancelled';
  if (e.error === 'server_error') return 'auth_server';
  return 'auth_failed';
}

/** The same address without the error params (and Supabase's `sb` marker), so a reload doesn't repeat the message. */
export function stripOAuthErrorParams(href: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  for (const key of [...ERROR_KEYS, 'sb']) url.searchParams.delete(key);
  const hash = splitHash(url.hash);
  for (const key of ERROR_KEYS) hash.delete(key);
  const rest = hash.toString();
  url.hash = rest ? `#${rest}` : '';
  return url.toString();
}
