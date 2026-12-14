/** Gemini setup on the free tier: model list with fallback, low thinking, room for the JSON. */
import {
  COOLDOWN_MS,
  isModelId,
  callWithFallback,
  resetCooldowns,
  checkProviders,
  DEFAULT_GEMINI_MODELS,
  errorReason,
  GeminiProvider,
  safeDetail,
  geminiModels,
  geminiThinking,
  THINKING_HEADROOM,
} from '../../supabase/functions/_shared/ai-provider.ts';

function fakeFetch(responder: (model: string) => { status: number; text?: string; error?: unknown }) {
  const calls: { model: string; body: Record<string, unknown> }[] = [];
  const fn = (async (url: string, init: { body: string }) => {
    const model = decodeURIComponent(/models\/([^:]+):/.exec(url)![1]!);
    calls.push({ model, body: JSON.parse(init.body) });
    const r = responder(model);
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      json: async () => (r.error ? { error: r.error } : { candidates: [{ content: { parts: [{ text: r.text ?? '{"ok":true}' }] } }] }),
    };
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const noSleep = { sleep: async () => undefined };
/** Three model ids for the fallback tests (independent of the current defaults). */
const THREE = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

beforeEach(() => resetCooldowns());

describe('geminiModels', () => {
  it('uses the free-tier defaults unless GEMINI_MODEL lists others', () => {
    expect(geminiModels(undefined)).toEqual(DEFAULT_GEMINI_MODELS);
    expect(geminiModels('  ')).toEqual(DEFAULT_GEMINI_MODELS);
    expect(geminiModels('gemini-x, gemini-y ,')).toEqual(['gemini-x', 'gemini-y']);
    expect(geminiModels('gemini-x, ../../etc, Gemini Y')).toEqual(['gemini-x']); // junk ids are dropped
  });
});

describe('Gemini request', () => {
  it('3.x models: low thinking and extra room so the JSON is not cut off', async () => {
    const { fn, calls } = fakeFetch(() => ({ status: 200 }));
    await new GeminiProvider('k', 'gemini-3.5-flash', fn).generateJson(
      { system: 's', user: 'u', maxOutputTokens: 1000 },
      new AbortController().signal,
    );
    const cfg = calls[0]!.body.generationConfig as Record<string, unknown>;
    expect(cfg.thinkingConfig).toEqual({ thinkingLevel: 'low' });
    expect(cfg.maxOutputTokens).toBe(1000 + THINKING_HEADROOM);
    expect(cfg.responseMimeType).toBe('application/json');
  });

  it('a picture goes inline next to the prompt', async () => {
    const { fn, calls } = fakeFetch(() => ({ status: 200 }));
    await new GeminiProvider('k', 'gemini-2.5-flash', fn).generateJson(
      { system: 's', user: 'u', image: { mimeType: 'image/png', base64: 'QUJD' } },
      new AbortController().signal,
    );
    const contents = calls[0]!.body.contents as { parts: unknown[] }[];
    expect(contents[0]!.parts).toEqual([{ text: 'u' }, { inline_data: { mime_type: 'image/png', data: 'QUJD' } }]);
  });

  it('older models get no thinking field', async () => {
    expect(geminiThinking('gemini-2.5-flash')).toBeNull();
    const { fn, calls } = fakeFetch(() => ({ status: 200 }));
    await new GeminiProvider('k', 'gemini-2.5-flash', fn).generateJson({ system: 's', user: 'u' }, new AbortController().signal);
    const cfg = calls[0]!.body.generationConfig as Record<string, unknown>;
    expect(cfg.thinkingConfig).toBeUndefined();
    expect(cfg.maxOutputTokens).toBe(2048);
  });

  it('a missing model or a used-up quota falls through to the next model', async () => {
    const { fn, calls } = fakeFetch((m) =>
      m === 'gemini-3.5-flash' ? { status: 404 } : m === 'gemini-3.5-flash-lite' ? { status: 429 } : { status: 200 },
    );
    const providers = THREE.map((m) => new GeminiProvider('k', m, fn));
    const res = await callWithFallback(providers, { system: 's', user: 'u' }, noSleep);
    expect(res.model).toBe('gemini-3.1-flash-lite');
    // 404 and 429 both move on at once: each model has its own quota.
    expect(calls.map((c) => c.model)).toEqual(['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
  });
});

/** A 403 from Google: the API is not enabled for the key's project (message names the project). */
const SERVICE_DISABLED = {
  code: 403,
  message: 'Generative Language API has not been used in project 1234567 before or it is disabled.',
  status: 'PERMISSION_DENIED',
  details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'SERVICE_DISABLED', domain: 'googleapis.com' }],
};

describe('AI error codes', () => {
  it("keeps only the provider's error code, never the message", async () => {
    expect(await errorReason({ json: async () => ({ error: SERVICE_DISABLED }) })).toBe('SERVICE_DISABLED');
    expect(await errorReason({ json: async () => ({ error: { code: 403, status: 'PERMISSION_DENIED' } }) })).toBe('PERMISSION_DENIED');
    expect(await errorReason({ json: async () => ({ error: { message: 'Invalid API Key', code: 'invalid_api_key' } }) })).toBe(
      'invalid_api_key',
    );
    expect(await errorReason({ json: async () => ({ error: { status: 'some words with spaces' } }) })).toBeNull();
    // Errors without an ErrorInfo reason: recognised by their wording, the wording itself never kept.
    const denied = { code: 403, message: 'Your project has been denied access. Please contact support.', status: 'PERMISSION_DENIED' };
    expect(await errorReason({ json: async () => ({ error: denied }) })).toBe('PROJECT_DENIED');
    const leaked = { code: 403, message: 'Your API key was reported as leaked. Please use another API key.', status: 'PERMISSION_DENIED' };
    expect(await errorReason({ json: async () => ({ error: leaked }) })).toBe('API_KEY_LEAKED');
    const old = { code: 404, message: 'This model models/gemini-2.5-flash is no longer available to new users.', status: 'NOT_FOUND' };
    expect(await errorReason({ json: async () => ({ error: old }) })).toBe('MODEL_NOT_FOR_NEW_USERS');
    expect(await errorReason({ json: async () => null })).toBeNull();
    expect(
      await errorReason({
        json: async () => {
          throw new SyntaxError('not JSON');
        },
      }),
    ).toBeNull();
  });

  it('ai_error logs say why a key was refused', async () => {
    const { fn } = fakeFetch(() => ({ status: 403, error: SERVICE_DISABLED }));
    const events: Record<string, unknown>[] = [];
    await expect(
      callWithFallback(
        [new GeminiProvider('k', 'gemini-3.5-flash', fn)],
        { system: 's', user: 'u' },
        { ...noSleep, log: (e) => events.push(e) },
      ),
    ).rejects.toMatchObject({ status: 403, reason: 'SERVICE_DISABLED' });
    expect(events).toEqual([expect.objectContaining({ event: 'ai_error', status: 403, reason: 'SERVICE_DISABLED', retryable: false })]);
    expect(JSON.stringify(events)).not.toContain('1234567');
  });
});

describe('AI health check', () => {
  it('asks each model once and reports which ones answer', async () => {
    const { fn, calls } = fakeFetch((m) =>
      m === 'gemini-3.5-flash'
        ? { status: 429, error: { code: 429, status: 'RESOURCE_EXHAUSTED' } }
        : m === 'gemini-3.5-flash-lite'
          ? { status: 404 }
          : { status: 200 },
    );
    const results = await checkProviders(
      THREE.map((m) => new GeminiProvider('k', m, fn)),
      noSleep,
    );
    expect(results.map((r) => [r.model, r.ok, r.status, r.reason])).toEqual([
      ['gemini-3.5-flash', false, 429, 'RESOURCE_EXHAUSTED'],
      ['gemini-3.5-flash-lite', false, 404, null],
      ['gemini-3.1-flash-lite', true, 200, null],
    ]);
    expect(calls).toHaveLength(3); // no retries, no fallback
    expect(calls[0]!.body.contents).toEqual([{ role: 'user', parts: [{ text: 'ping' }] }]);
  });

  it('no key configured: nothing to check', async () => {
    expect(await checkProviders([])).toEqual([]);
  });
});

describe('model ids', () => {
  it('accepts model names only', () => {
    expect(isModelId('gemini-3.8-flash')).toBe(true);
    expect(isModelId('gemini-3.5-flash-lite')).toBe(true);
    for (const bad of ['', 'Gemini', 'a', '../x', 'gemini 3', 'x'.repeat(70), 42, null]) expect(isModelId(bad)).toBe(false);
  });
});

describe('safe error detail (health check only)', () => {
  it('drops keys, project numbers and emails, keeps the gist', () => {
    const msg =
      "Permission denied: Consumer 'api_key:AQ.Ab8RFAKEFAKEFAKE' has been suspended in project 1234567890 for owner a.b@example.com";
    const out = safeDetail(msg);
    expect(out).toContain('Permission denied');
    expect(out).toContain('suspended');
    expect(out).not.toMatch(/AQ\.|FAKE|1234567890|example\.com/);
    expect(safeDetail('key=AIzaSyFAKE123 rejected')).not.toContain('AIza');
    expect(safeDetail('x'.repeat(500))).toHaveLength(160);
  });

  it('the health check shows it, the ai_error log does not', async () => {
    const leakedish = { code: 403, message: 'Strange refusal for project 987654321', status: 'PERMISSION_DENIED' };
    const { fn } = fakeFetch(() => ({ status: 403, error: leakedish }));
    const events: Record<string, unknown>[] = [];
    const [r] = await checkProviders([new GeminiProvider('k', 'gemini-3.8-flash', fn)], { ...noSleep, log: (e) => events.push(e) });
    expect(r).toMatchObject({ ok: false, status: 403, reason: 'PERMISSION_DENIED', detail: 'Strange refusal for project #' });
    expect(JSON.stringify(events)).not.toContain('Strange refusal');
  });
});

describe('busy-model cooldown', () => {
  it('a model that just answered 503 is skipped by the next call for a minute', async () => {
    let clock = 1_000_000;
    const { fn, calls } = fakeFetch((m) => (m === 'busy' ? { status: 503, error: { code: 503, status: 'UNAVAILABLE' } } : { status: 200 }));
    const chain = [new GeminiProvider('k', 'busy', fn), new GeminiProvider('k', 'calm', fn)];
    const opts = { ...noSleep, now: () => clock };
    await callWithFallback(chain, { system: 's', user: 'u' }, opts);
    await callWithFallback(chain, { system: 's', user: 'u' }, opts);
    expect(calls.map((c) => c.model)).toEqual(['busy', 'calm', 'calm']); // no second wait on "busy"
    clock += COOLDOWN_MS + 1;
    await callWithFallback(chain, { system: 's', user: 'u' }, opts);
    expect(calls.map((c) => c.model).slice(3)).toEqual(['busy', 'calm']); // tried again after a minute
  });

  it('when every model is cooling down they are all tried anyway', async () => {
    const { fn, calls } = fakeFetch(() => ({ status: 503, error: { code: 503, status: 'UNAVAILABLE' } }));
    const only = [new GeminiProvider('k', 'solo', fn)];
    await expect(callWithFallback(only, { system: 's', user: 'u' }, { ...noSleep, retries: 0 })).rejects.toMatchObject({ status: 503 });
    await expect(callWithFallback(only, { system: 's', user: 'u' }, { ...noSleep, retries: 0 })).rejects.toMatchObject({ status: 503 });
    expect(calls).toHaveLength(2);
  });

  it('an answer clears the cooldown; a refused key (403) does not start one', async () => {
    let clock = 0;
    let busy = true;
    const { fn, calls } = fakeFetch((m) =>
      m === 'flaky' && busy
        ? { status: 503, error: { status: 'UNAVAILABLE' } }
        : m === 'denied'
          ? { status: 403, error: { status: 'PERMISSION_DENIED' } }
          : { status: 200 },
    );
    const opts = { ...noSleep, now: () => clock };
    await callWithFallback([new GeminiProvider('k', 'denied', fn), new GeminiProvider('k', 'ok', fn)], { system: 's', user: 'u' }, opts);
    await callWithFallback([new GeminiProvider('k', 'denied', fn), new GeminiProvider('k', 'ok', fn)], { system: 's', user: 'u' }, opts);
    expect(calls.filter((c) => c.model === 'denied')).toHaveLength(2); // not retryable: no cooldown
    await callWithFallback([new GeminiProvider('k', 'flaky', fn), new GeminiProvider('k', 'ok', fn)], { system: 's', user: 'u' }, opts);
    busy = false;
    clock += COOLDOWN_MS + 1;
    await callWithFallback([new GeminiProvider('k', 'flaky', fn), new GeminiProvider('k', 'ok', fn)], { system: 's', user: 'u' }, opts);
    await callWithFallback([new GeminiProvider('k', 'flaky', fn), new GeminiProvider('k', 'ok', fn)], { system: 's', user: 'u' }, opts);
    expect(calls.filter((c) => c.model === 'flaky')).toHaveLength(3); // answered again → back in the chain
  });
});
