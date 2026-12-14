/** gcal-auth config check: says what is wrong with the Google secrets without ever returning one. */
import { checkGcalConfig } from '../../supabase/functions/gcal-auth/health.ts';

const SECRET = 'GOCSPX-not-a-real-secret-123';
const CLIENT = '1234567890-abcdefghijklmnop.apps.googleusercontent.com';
const BASE: Record<string, string> = {
  SUPABASE_URL: 'https://ref.supabase.co',
  GOOGLE_OAUTH_CLIENT_ID: CLIENT,
  GOOGLE_OAUTH_CLIENT_SECRET: SECRET,
  GOOGLE_OAUTH_REDIRECT_URI: 'https://ref.supabase.co/functions/v1/gcal-auth/callback',
  WEB_APP_URL: 'https://nhip.example/',
};

/** Fake Google: token endpoint answers `token`, the consent page answers `consent`. */
function google(token: object, consent: { status: number; location?: string; body?: string }) {
  const calls: string[] = [];
  const fetchFn = (async (url: string | URL) => {
    const u = String(url);
    calls.push(u.split('?')[0]!);
    if (u.startsWith('https://oauth2.googleapis.com/token')) return new Response(JSON.stringify(token), { status: 400 });
    return new Response(consent.body ?? '', {
      status: consent.status,
      headers: consent.location ? { location: consent.location } : {},
    });
  }) as typeof fetch;
  return { fetchFn, calls };
}

const run = (vars: Record<string, string>, g: ReturnType<typeof google>) => checkGcalConfig((n) => vars[n], g.fetchFn);

describe('gcal-auth config check', () => {
  it('all set and accepted by Google', async () => {
    const g = google(
      { error: 'invalid_grant', error_description: 'Malformed auth code.' },
      { status: 302, location: 'https://accounts.google.com/v3/signin/identifier?x=1' },
    );
    const h = await run(BASE, g);
    expect(h).toEqual({
      secrets: { GOOGLE_OAUTH_CLIENT_ID: true, GOOGLE_OAUTH_CLIENT_SECRET: true, GOOGLE_OAUTH_REDIRECT_URI: true, WEB_APP_URL: true },
      clientIdShape: true,
      redirectUri: 'ok',
      redirectUriValue: BASE.GOOGLE_OAUTH_REDIRECT_URI,
      webAppOrigin: 'https://nhip.example',
      client: 'ok',
      consentPage: 'ok',
    });
    expect(JSON.stringify(h)).not.toContain(SECRET);
    expect(JSON.stringify(h)).not.toContain(CLIENT);
  });

  it('tells an unknown client id from a wrong secret', async () => {
    const notFound = await run(
      BASE,
      google({ error: 'invalid_client', error_description: 'The OAuth client was not found.' }, { status: 302, location: '/x' }),
    );
    expect(notFound.client).toBe('client_not_found');
    const wrong = await run(BASE, google({ error: 'invalid_client', error_description: 'Unauthorized' }, { status: 302, location: '/x' }));
    expect(wrong.client).toBe('wrong_secret');
  });

  it('reads the error code from the consent page, never the page itself', async () => {
    const page = await run(
      BASE,
      google({ error: 'invalid_grant' }, { status: 400, body: '<html>Error 400: redirect_uri_mismatch … secret stuff</html>' }),
    );
    expect(page.consentPage).toBe('redirect_uri_mismatch');
    const authError = btoa('\n\x15redirect_uri_mismatch\x12\x05other');
    const redirected = await run(
      BASE,
      google(
        { error: 'invalid_grant' },
        { status: 302, location: `https://accounts.google.com/signin/oauth/error/v2?authError=${encodeURIComponent(authError)}` },
      ),
    );
    expect(redirected.consentPage).toBe('redirect_uri_mismatch');
  });

  it('missing or different values: no call to Google, the mistake is named', async () => {
    const vars = {
      ...BASE,
      GOOGLE_OAUTH_CLIENT_SECRET: '',
      GOOGLE_OAUTH_REDIRECT_URI: 'https://ref.supabase.co/functions/v1/gcal-auth/callback/',
    };
    const g = google({}, { status: 200 });
    const h = await run(vars, g);
    expect(h.secrets.GOOGLE_OAUTH_CLIENT_SECRET).toBe(false);
    expect(h.redirectUri).toBe('different');
    expect(h.client).toBe('skipped');
    expect(g.calls).toEqual([]);
    const badId = await run(
      { ...BASE, GOOGLE_OAUTH_CLIENT_ID: 'GOCSPX-pasted-the-secret' },
      google({ error: 'invalid_client', error_description: 'The OAuth client was not found.' }, { status: 400 }),
    );
    expect(badId.clientIdShape).toBe(false);
    expect(badId.client).toBe('client_not_found');
  });
});
