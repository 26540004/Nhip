import { judgeKeyCheck, KEY_SHAPE } from '../../supabase/functions/_shared/ai-key-core.ts';
import { errorReason } from '../../supabase/functions/_shared/ai-provider.ts';

const r = (status: number | null, reason: string | null = null) => ({ ok: status === 200, status, reason });

describe('own Gemini key (Cài đặt › Khoá AI)', () => {
  it('accepts things shaped like keys, refuses pasted junk', () => {
    expect(KEY_SHAPE.test('AIzaSyD-FAKE_fake1234567890abcdefXYZ')).toBe(true);
    expect(KEY_SHAPE.test('AQ.FAKEfake-FAKE_fake.1234567890abcd')).toBe(true);
    for (const junk of [
      '',
      'short',
      'GEMINI_API_KEY=AQ.FAKEfake1234567890',
      '"AQ.FAKEfake1234567890abcd"',
      'AQ.FAKE fake 1234567890',
      'x'.repeat(201),
    ]) {
      expect(KEY_SHAPE.test(junk)).toBe(false);
    }
  });

  it('any answer — or only "free quota used up" — proves the key works', () => {
    expect(judgeKeyCheck([r(503, 'UNAVAILABLE'), r(200)])).toEqual({ ok: true });
    expect(judgeKeyCheck([r(429, 'RESOURCE_EXHAUSTED'), r(429, 'RESOURCE_EXHAUSTED')])).toEqual({ ok: true });
  });

  it('says why Google refused it', () => {
    expect(judgeKeyCheck([r(403, 'FREE_TIER_UNAVAILABLE'), r(403, 'FREE_TIER_UNAVAILABLE')])).toEqual({
      ok: false,
      code: 'key_no_free_tier',
      reason: 'FREE_TIER_UNAVAILABLE',
    });
    expect(judgeKeyCheck([r(400, 'API_KEY_INVALID'), r(400, 'API_KEY_INVALID')])).toMatchObject({ ok: false, code: 'key_invalid' });
    expect(judgeKeyCheck([r(403, 'API_KEY_LEAKED'), r(503)])).toEqual({ ok: false, code: 'key_denied', reason: 'API_KEY_LEAKED' });
  });

  it('busy or silent models: cannot tell yet', () => {
    expect(judgeKeyCheck([r(503, 'UNAVAILABLE'), r(null)])).toEqual({ ok: false, code: 'ai_busy', reason: null });
    expect(judgeKeyCheck([])).toEqual({ ok: false, code: 'ai_busy', reason: null });
  });

  it('recognises Google\'s "free tier is not available" refusal (12/12)', async () => {
    const error = {
      code: 403,
      message: 'The Gemini API free tier is not available for this project. To use the Gemini API, please set up billing.',
      status: 'PERMISSION_DENIED',
    };
    expect(await errorReason({ json: async () => ({ error }) })).toBe('FREE_TIER_UNAVAILABLE');
  });
});
