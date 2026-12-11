import { oauthErrorCode, oauthErrorFromUrl, stripOAuthErrorParams } from '../features/auth/oauthError';
import { vi } from '../i18n/vi';

const APP = 'https://nhip.example';

/** Supabase puts the error in the query and repeats it in the hash. */
const redirect = (params: Record<string, string>) => {
  const q = new URLSearchParams(params).toString();
  return `${APP}/?${q}&sb=#${q}`;
};

describe('OAuth redirect errors (web sign-in)', () => {
  it('ignores normal addresses and a successful sign-in', () => {
    expect(oauthErrorFromUrl(`${APP}/`)).toBeNull();
    expect(oauthErrorFromUrl(`${APP}/?code=abc123`)).toBeNull();
    expect(oauthErrorFromUrl('not a url')).toBeNull();
  });

  it('wrong Google client secret → server error message', () => {
    const e = oauthErrorFromUrl(
      redirect({ error: 'server_error', error_code: 'unexpected_failure', error_description: 'Unable to exchange external code: x' }),
    );
    expect(e).toEqual({ error: 'server_error', code: 'unexpected_failure', description: 'Unable to exchange external code: x' });
    expect(oauthErrorCode(e!)).toBe('auth_server');
  });

  it('sign-ups switched off → explains that new accounts are locked', () => {
    const e = oauthErrorFromUrl(
      redirect({ error: 'access_denied', error_code: 'signup_disabled', error_description: 'Signups not allowed for this instance' }),
    );
    expect(oauthErrorCode(e!)).toBe('auth_signup_disabled');
    // Older servers send only the description.
    expect(oauthErrorCode({ error: 'access_denied', code: null, description: 'Signups not allowed for this instance' })).toBe(
      'auth_signup_disabled',
    );
  });

  it('closing the Google consent screen counts as cancelled', () => {
    const e = oauthErrorFromUrl(`${APP}/#error=access_denied&error_description=The+user+denied`);
    expect(e?.error).toBe('access_denied');
    expect(oauthErrorCode(e!)).toBe('auth_cancelled');
  });

  it('anything else is a generic sign-in failure', () => {
    expect(oauthErrorCode({ error: 'invalid_request', code: 'bad_oauth_state', description: '' })).toBe('auth_failed');
    expect(oauthErrorCode({ error: 'access_denied', code: 'user_banned', description: '' })).toBe('auth_failed');
  });

  it('every code has Vietnamese text', () => {
    for (const code of ['auth_signup_disabled', 'auth_cancelled', 'auth_server', 'auth_failed']) expect(vi.errors[code]).toBeTruthy();
  });

  it('removes only the error params from the address bar', () => {
    const href = `${APP}/today?tab=work&error=server_error&error_code=unexpected_failure&error_description=x&sb=#error=server_error&error_description=x`;
    expect(stripOAuthErrorParams(href)).toBe(`${APP}/today?tab=work`);
    expect(stripOAuthErrorParams(`${APP}/?code=abc`)).toBe(`${APP}/?code=abc`);
    expect(stripOAuthErrorParams(`${APP}/#error=x&keep=1`)).toBe(`${APP}/#keep=1`);
  });
});
