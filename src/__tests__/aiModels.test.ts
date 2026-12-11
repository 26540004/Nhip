/** Gemini setup on the free tier: model list with fallback, low thinking, room for the JSON. */
import {
  callWithFallback,
  DEFAULT_GEMINI_MODELS,
  GeminiProvider,
  geminiModels,
  geminiThinking,
  THINKING_HEADROOM,
} from '../../supabase/functions/_shared/ai-provider.ts';

function fakeFetch(responder: (model: string) => { status: number; text?: string }) {
  const calls: { model: string; body: Record<string, unknown> }[] = [];
  const fn = (async (url: string, init: { body: string }) => {
    const model = decodeURIComponent(/models\/([^:]+):/.exec(url)![1]!);
    calls.push({ model, body: JSON.parse(init.body) });
    const r = responder(model);
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      json: async () => ({ candidates: [{ content: { parts: [{ text: r.text ?? '{"ok":true}' }] } }] }),
    };
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const noSleep = { sleep: async () => undefined };

describe('geminiModels', () => {
  it('uses the free-tier defaults unless GEMINI_MODEL lists others', () => {
    expect(geminiModels(undefined)).toEqual(DEFAULT_GEMINI_MODELS);
    expect(geminiModels('  ')).toEqual(DEFAULT_GEMINI_MODELS);
    expect(geminiModels('gemini-x, gemini-y ,')).toEqual(['gemini-x', 'gemini-y']);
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
    const providers = DEFAULT_GEMINI_MODELS.map((m) => new GeminiProvider('k', m, fn));
    const res = await callWithFallback(providers, { system: 's', user: 'u' }, noSleep);
    expect(res.model).toBe('gemini-3.1-flash-lite');
    // 404: no retry; 429: retried once before moving on.
    expect(calls.map((c) => c.model)).toEqual([
      'gemini-3.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
    ]);
  });
});
