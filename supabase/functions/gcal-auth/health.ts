/**
 * gcal-auth config check for the admin (service key / cron token only): which Google OAuth
 * secrets are set and whether Google accepts them. Never returns or logs a secret value.
 *
 *   select public.invoke_edge_function('gcal-auth', '{}');   -- then read net._http_response
 */
import { buildAuthUrl } from '../_shared/google.ts';

export const GCAL_SECRETS = ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET', 'GOOGLE_OAUTH_REDIRECT_URI', 'WEB_APP_URL'] as const;

/** Error codes Google can show for a bad OAuth request (only the code is ever returned). */
const GOOGLE_ERRORS = [
  'redirect_uri_mismatch',
  'invalid_client',
  'deleted_client',
  'disabled_client',
  'unauthorized_client',
  'invalid_request',
  'access_denied',
  'org_internal',
];

export interface GcalHealth {
  secrets: Record<(typeof GCAL_SECRETS)[number], boolean>;
  clientIdShape: boolean;
  redirectUri: 'ok' | 'missing' | 'different';
  /** Public values (they appear in the browser during sign-in), shown so a typo is visible. */
  redirectUriValue: string | null;
  webAppOrigin: string | null;
  /** Token endpoint with a dummy code: `invalid_grant` means Google accepted the client id + secret. */
  client: string;
  /** Google's consent page for the real sign-in URL: 'ok' or the error code it shows. */
  consentPage: string;
}

type Get = (name: string) => string | undefined;

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return 'invalid';
  }
}

/** Known error code inside a redirect to Google's error page (`authError` is base64). */
function errorInRedirect(location: string): string {
  let text = location;
  const m = /authError=([^&]+)/.exec(location);
  if (m) {
    try {
      text += atob(decodeURIComponent(m[1]!).replace(/-/g, '+').replace(/_/g, '/'));
    } catch {
      /* not base64: the URL alone */
    }
  }
  return GOOGLE_ERRORS.find((c) => text.includes(c)) ?? 'error_page';
}

export async function checkGcalConfig(get: Get, fetchFn: typeof fetch = fetch): Promise<GcalHealth> {
  const secrets = Object.fromEntries(GCAL_SECRETS.map((n) => [n, Boolean(get(n))])) as GcalHealth['secrets'];
  const clientId = get('GOOGLE_OAUTH_CLIENT_ID') ?? '';
  const clientSecret = get('GOOGLE_OAUTH_CLIENT_SECRET') ?? '';
  const redirectUri = get('GOOGLE_OAUTH_REDIRECT_URI') ?? '';
  const expected = `${get('SUPABASE_URL') ?? ''}/functions/v1/gcal-auth/callback`;
  const out: GcalHealth = {
    secrets,
    clientIdShape: /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(clientId),
    redirectUri: !redirectUri ? 'missing' : redirectUri === expected ? 'ok' : 'different',
    redirectUriValue: redirectUri || null,
    webAppOrigin: originOf(get('WEB_APP_URL')),
    client: 'skipped',
    consentPage: 'skipped',
  };
  if (!clientId || !clientSecret || !redirectUri) return out;

  try {
    const res = await fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: 'nhip-config-check',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string };
    if (data.error === 'invalid_grant') out.client = 'ok';
    else if (data.error === 'invalid_client')
      out.client = /not found/i.test(data.error_description ?? '') ? 'client_not_found' : 'wrong_secret';
    else out.client = `other:${/^[a-z_]{1,40}$/.test(data.error ?? '') ? data.error : res.status}`;
  } catch {
    out.client = 'other:network';
  }

  try {
    const res = await fetchFn(buildAuthUrl({ clientId, clientSecret, redirectUri }, 'nhip-config-check'), { redirect: 'manual' });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location') ?? '';
      out.consentPage = /error/i.test(location) ? errorInRedirect(location) : 'ok';
    } else if (res.status >= 400) {
      const body = await res.text().catch(() => '');
      out.consentPage = GOOGLE_ERRORS.find((c) => body.includes(c)) ?? `status_${res.status}`;
    } else {
      out.consentPage = 'ok';
    }
  } catch {
    out.consentPage = 'network';
  }
  return out;
}
