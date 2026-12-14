/**
 * Provider-agnostic AI access for Edge Functions.
 *
 * - Primary: Google Gemini (model id from GEMINI_MODEL), fallback: Groq OpenAI-compatible
 *   endpoint (model id from GROQ_MODEL). Model ids are never hardcoded.
 * - Any error moves straight on to the next provider/model (separate quota, no waiting on a
 *   busy model); the last one is retried with backoff on 429 / 5xx / timeout. Audio requests
 *   only go to providers that support audio.
 * - No environment access here: callers pass keys/models in, so this file also runs in Jest.
 * - Never logs prompt or response content (privacy mode audits rely on this).
 */
import type { z } from 'zod';

export interface AIRequest {
  system: string;
  user: string;
  /** Inline audio (base64) for transcription; only providers with `supportsAudio`. */
  audio?: { mimeType: string; base64: string };
  /** Inline image (base64), e.g. a screenshot to read; only providers with `supportsImages`. */
  image?: { mimeType: string; base64: string };
  temperature?: number;
  maxOutputTokens?: number;
}

export interface AIResponse {
  text: string;
  provider: string;
  model: string;
}

export interface AIProvider {
  readonly name: string;
  readonly model: string;
  readonly supportsAudio: boolean;
  /** Reads inline images (vision). */
  readonly supportsImages?: boolean;
  generateJson(req: AIRequest, signal: AbortSignal): Promise<AIResponse>;
}

export class AIError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly retryable: boolean,
    readonly provider: string,
    /** The provider's error code ("SERVICE_DISABLED", "API_KEY_INVALID"…), when it sent one. */
    readonly reason: string | null = null,
    /** Its message with keys, ids, numbers and emails removed: shown by the health check only, never logged. */
    readonly detail: string | null = null,
  ) {
    super(message);
    this.name = 'AIError';
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 408 || status >= 500;
}

const ERROR_CODE = /^[A-Za-z][A-Za-z0-9_]{2,63}$/;

/** Google errors that come without an ErrorInfo reason, recognised by their wording. */
const KNOWN_MESSAGES: readonly [RegExp, string][] = [
  [/reported as leaked/i, 'API_KEY_LEAKED'],
  [/project has been denied access/i, 'PROJECT_DENIED'],
  [/caller does not have permission/i, 'CALLER_NOT_PERMITTED'],
  [/unregistered callers/i, 'API_KEY_MISSING'],
  [/(no longer|not) available to new users/i, 'MODEL_NOT_FOR_NEW_USERS'],
  [/free tier is not available/i, 'FREE_TIER_UNAVAILABLE'],
  [/missing a valid API key/i, 'API_KEY_MISSING'],
  [/API key not valid/i, 'API_KEY_INVALID'],
  [/API key expired/i, 'API_KEY_EXPIRED'],
  [/suspended/i, 'CONSUMER_SUSPENDED'],
  [/location is not supported|country is not supported|region is not supported/i, 'LOCATION_NOT_SUPPORTED'],
];

/**
 * A provider message made safe to show: no key-like strings, no long numbers (project numbers),
 * no emails, at most 160 characters.
 */
export function safeDetail(message: string): string {
  return message
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '…')
    .replace(/\b(AIza|AQ\.|GOCSPX-|sk-|gsk_|ya29\.|sb_)[\w.-]*/g, '…')
    .replace(/(api_key:|key[=:]\s*)[^\s'",]+/gi, '$1…')
    .replace(/\d{4,}/g, '#')
    .slice(0, 160);
}

/**
 * The error code of a failed call: Google's ErrorInfo reason ("SERVICE_DISABLED",
 * "API_KEY_INVALID"…), a code for a known message ("PROJECT_DENIED"…), else the status
 * ("PERMISSION_DENIED") or Groq's code ("invalid_api_key"). Only identifier-like codes come
 * out — never the message itself, which can name the project — so the result is safe to log.
 */
export async function errorReason(res: { json(): Promise<unknown> }): Promise<string | null> {
  return (await errorInfo(res)).reason;
}

/** errorReason plus the cleaned-up message (see safeDetail). */
export async function errorInfo(res: { json(): Promise<unknown> }): Promise<{ reason: string | null; detail: string | null }> {
  try {
    const body = (await res.json()) as { error?: { status?: unknown; code?: unknown; message?: unknown; details?: unknown } } | null;
    const err = body?.error;
    if (!err) return { reason: null, detail: null };
    const details = Array.isArray(err.details) ? err.details : [];
    const message = typeof err.message === 'string' ? err.message : '';
    const known = KNOWN_MESSAGES.find(([re]) => re.test(message))?.[1];
    const found = [...details.map((d) => (d as { reason?: unknown } | null)?.reason), known, err.status, err.code].find(
      (c): c is string => typeof c === 'string' && ERROR_CODE.test(c),
    );
    return { reason: found ?? null, detail: message ? safeDetail(message) : null };
  } catch {
    return { reason: null, detail: null };
  }
}

type FetchFn = typeof fetch;

/**
 * Gemini models on the free tier, most dependable first. A missing, busy or used-up model moves
 * on to the next. The Flash-Lite models answer in 1–2 s; on 12–13/12/2026 gemini-3.6-flash and
 * gemini-3.8-flash often answered 503 "high demand" or nothing within the timeout, so they are
 * backups. Code checks and completes every answer, so the lighter models are good enough.
 */
export const DEFAULT_GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];

const MODEL_ID = /^[a-z0-9][a-z0-9.-]{1,63}$/;

/** A plausible model id ("gemini-3.8-flash"); anything else is ignored. */
export function isModelId(value: unknown): value is string {
  return typeof value === 'string' && MODEL_ID.test(value);
}

/** GEMINI_MODEL may list several ids, comma-separated; unset → the defaults above. */
export function geminiModels(value: string | undefined): string[] {
  const list = (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(isModelId);
  return list.length ? list : DEFAULT_GEMINI_MODELS;
}

/** Extra output tokens allowed for the model's (low) thinking. */
export const THINKING_HEADROOM = 2048;

/**
 * Gemini 3.x models think by default (medium/high on Flash). Extraction and planning here are
 * short structured tasks: ask for low thinking (faster, cheaper on the free quota). Older
 * models use a different field, so nothing is sent for them.
 */
export function geminiThinking(model: string): { thinkingLevel: 'low' } | null {
  return /^gemini-([3-9]|\d{2,})/.test(model) ? { thinkingLevel: 'low' } : null;
}

export class GeminiProvider implements AIProvider {
  readonly name = 'gemini';
  readonly supportsAudio = true;
  readonly supportsImages = true;
  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly fetchFn: FetchFn = fetch,
    /** Override for API gateways / regional proxies (GEMINI_BASE_URL). */
    private readonly baseUrl = 'https://generativelanguage.googleapis.com',
  ) {}

  async generateJson(req: AIRequest, signal: AbortSignal): Promise<AIResponse> {
    const url = `${this.baseUrl}/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const thinking = geminiThinking(this.model);
    const parts: unknown[] = [{ text: req.user }];
    if (req.audio) parts.push({ inline_data: { mime_type: req.audio.mimeType, data: req.audio.base64 } });
    if (req.image) parts.push({ inline_data: { mime_type: req.image.mimeType, data: req.image.base64 } });
    const res = await this.fetchFn(url, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: req.system }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: req.temperature ?? 0.2,
          // Thought tokens count toward the cap: leave room so the JSON is never cut off.
          maxOutputTokens: (req.maxOutputTokens ?? 2048) + (thinking ? THINKING_HEADROOM : 0),
          ...(thinking ? { thinkingConfig: thinking } : null),
        },
      }),
    });
    if (!res.ok) {
      const info = await errorInfo(res);
      throw new AIError(`gemini HTTP ${res.status}`, res.status, isRetryableStatus(res.status), this.name, info.reason, info.detail);
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (!text) throw new AIError('gemini empty response', null, true, this.name);
    return { text, provider: this.name, model: this.model };
  }
}

export class GroqProvider implements AIProvider {
  readonly name = 'groq';
  readonly supportsAudio = false;
  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly fetchFn: FetchFn = fetch,
    /** Override for API gateways (GROQ_BASE_URL). */
    private readonly baseUrl = 'https://api.groq.com',
  ) {}

  async generateJson(req: AIRequest, signal: AbortSignal): Promise<AIResponse> {
    if (req.audio || req.image) throw new AIError('groq: audio/images not supported', null, false, this.name);
    const res = await this.fetchFn(`${this.baseUrl}/openai/v1/chat/completions`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        model: this.model,
        temperature: req.temperature ?? 0.2,
        max_tokens: req.maxOutputTokens ?? 2048,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
      }),
    });
    if (!res.ok) {
      const info = await errorInfo(res);
      throw new AIError(`groq HTTP ${res.status}`, res.status, isRetryableStatus(res.status), this.name, info.reason, info.detail);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content ?? '';
    if (!text) throw new AIError('groq empty response', null, true, this.name);
    return { text, provider: this.name, model: this.model };
  }
}

export interface CallOptions {
  timeoutMs?: number;
  /** Retries of the last provider for retryable errors (default 1); earlier ones move on at once. */
  retries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (event: Record<string, unknown>) => void;
  /** Clock for the busy-model cooldown (tests). */
  now?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * A model that just answered busy, rate-limited or not at all (503 / 429 / timeout) is skipped for
 * a minute by later calls in the same Edge isolate, so the next request does not wait on it
 * again. When every model is cooling down they are all tried anyway.
 */
export const COOLDOWN_MS = 60_000;
const cooldownUntil = new Map<string, number>();
const cooldownKey = (p: AIProvider) => `${p.name}:${p.model}`;

/** Forget all cooldowns (tests). */
export function resetCooldowns(): void {
  cooldownUntil.clear();
}

/** Try providers in order with backoff; return the first success. */
export async function callWithFallback(providers: readonly AIProvider[], req: AIRequest, opts: CallOptions = {}): Promise<AIResponse> {
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const retries = opts.retries ?? 1;
  const base = opts.baseDelayMs ?? 600;
  const sleep = opts.sleep ?? defaultSleep;
  const now = opts.now ?? Date.now;
  const capable = providers.filter((p) => (!req.audio || p.supportsAudio) && (!req.image || p.supportsImages === true));
  if (capable.length === 0) throw new AIError('no AI provider configured', null, false, 'none');
  const ready = capable.filter((p) => (cooldownUntil.get(cooldownKey(p)) ?? 0) <= now());
  const usable = ready.length ? ready : capable;

  let lastError: unknown = null;
  for (const [i, provider] of usable.entries()) {
    const last = i === usable.length - 1;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const started = Date.now();
      try {
        const res = await provider.generateJson(req, controller.signal);
        cooldownUntil.delete(cooldownKey(provider));
        opts.log?.({ event: 'ai_ok', provider: provider.name, model: provider.model, attempt, ms: Date.now() - started });
        return res;
      } catch (e) {
        const aborted = controller.signal.aborted;
        const err =
          e instanceof AIError
            ? e
            : new AIError(aborted ? `${provider.name} timeout` : `${provider.name} network error`, null, true, provider.name);
        lastError = err;
        opts.log?.({
          event: 'ai_error',
          provider: provider.name,
          model: provider.model,
          attempt,
          status: err.status,
          ...(err.reason ? { reason: err.reason } : null),
          retryable: err.retryable,
        });
        if (err.retryable) cooldownUntil.set(cooldownKey(provider), now() + COOLDOWN_MS);
        // Another provider/model is left: try it now. Only the last one is retried.
        if (!err.retryable || !last) break;
        if (attempt < retries) await sleep(base * 2 ** attempt + Math.floor(Math.random() * 100));
      } finally {
        clearTimeout(timer);
      }
    }
  }
  throw lastError instanceof AIError ? lastError : new AIError('all AI providers failed', null, true, 'all');
}

export interface ProviderHealth {
  provider: string;
  model: string;
  ok: boolean;
  status: number | null;
  reason: string | null;
  /** Cleaned-up provider message (safeDetail), for diagnosing a refused key. */
  detail: string | null;
  ms: number;
}

/** A tiny request with no user data: enough to see whether a key and model answer. */
export const HEALTH_REQUEST: AIRequest = {
  system: 'Health check. Reply with exactly this JSON object: {"ok":true}',
  user: 'ping',
  temperature: 0,
  maxOutputTokens: 16,
};

/** Ask each provider/model once (no retries, no fallback) and report which ones answer. */
export async function checkProviders(providers: readonly AIProvider[], opts: CallOptions = {}): Promise<ProviderHealth[]> {
  const out: ProviderHealth[] = [];
  for (const p of providers) {
    const started = Date.now();
    try {
      await callWithFallback([p], HEALTH_REQUEST, { ...opts, retries: 0 });
      out.push({ provider: p.name, model: p.model, ok: true, status: 200, reason: null, detail: null, ms: Date.now() - started });
    } catch (e) {
      const err = e instanceof AIError ? e : null;
      out.push({
        provider: p.name,
        model: p.model,
        ok: false,
        status: err?.status ?? null,
        reason: err?.reason ?? null,
        detail: err?.detail ?? null,
        ms: Date.now() - started,
      });
    }
  }
  return out;
}

export interface StructuredProbe {
  provider: string;
  model: string;
  ok: boolean;
  status: number | null;
  reason: string | null;
  /** Schema problems of the raw answer (paths and codes). */
  issues: string[];
  /** The raw answer, cut to 1500 characters. Only for synthetic samples (health check). */
  raw: string | null;
  ms: number;
}

/**
 * Diagnostics (service calls only, synthetic input): ask each provider once, without fallback,
 * repair or retry, and report whether its raw answer passes the schema.
 */
export async function probeStructured<T>(
  providers: readonly AIProvider[],
  schema: z.ZodType<T>,
  req: AIRequest,
  opts: CallOptions = {},
): Promise<StructuredProbe[]> {
  const out: StructuredProbe[] = [];
  for (const p of providers) {
    const started = Date.now();
    const base = { provider: p.name, model: p.model };
    try {
      const res = await callWithFallback([p], req, { ...opts, retries: 0 });
      let issues: string[] = [];
      try {
        const parsed = schema.safeParse(extractJson(res.text));
        if (!parsed.success) issues = issueCodes(parsed.error);
      } catch {
        issues = ['(root):invalid_json'];
      }
      out.push({
        ...base,
        ok: issues.length === 0,
        status: 200,
        reason: null,
        issues,
        raw: res.text.slice(0, 1500),
        ms: Date.now() - started,
      });
    } catch (e) {
      const err = e instanceof AIError ? e : null;
      out.push({
        ...base,
        ok: false,
        status: err?.status ?? null,
        reason: err?.reason ?? null,
        issues: [],
        raw: null,
        ms: Date.now() - started,
      });
    }
  }
  return out;
}

export class SchemaError extends Error {
  constructor(readonly issues: string) {
    super('AI response did not match schema');
    this.name = 'SchemaError';
  }
}

/** Strip ```json fences some models add despite JSON mode. */
export function extractJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '');
  return JSON.parse(trimmed);
}

/**
 * Call AI and validate with Zod. On schema failure retry once, telling the model what was
 * wrong; a second failure throws SchemaError (caller falls back).
 */
/** Where and why a value failed its schema ("tasks.0.priority:invalid_type"): paths and codes only, never values. */
export function issueCodes(error: z.ZodError): string[] {
  return error.issues.slice(0, 8).map((x) => `${x.path.join('.') || '(root)'}:${x.code}`);
}

/** The same providers, starting with the one that just answered (it is up; earlier ones may be busy). */
function startingWith(providers: readonly AIProvider[], res: AIResponse): readonly AIProvider[] {
  const i = providers.findIndex((p) => p.name === res.provider && p.model === res.model);
  return i <= 0 ? providers : [...providers.slice(i), ...providers.slice(0, i)];
}

export async function generateStructured<T>(
  providers: readonly AIProvider[],
  schema: z.ZodType<T>,
  req: AIRequest,
  opts: CallOptions = {},
): Promise<{ data: T; provider: string; model: string }> {
  let request = req;
  let order = providers;
  let issues = '';
  for (let i = 0; i < 2; i++) {
    const res = await callWithFallback(order, request, opts);
    // A second try goes back to the provider that answered first, not to a busy one before it.
    order = startingWith(providers, res);
    let parsed: unknown;
    try {
      parsed = extractJson(res.text);
    } catch {
      issues = 'Response was not valid JSON.';
      request = { ...req, user: `${req.user}\n\nYour previous answer was invalid: ${issues} Return ONLY the JSON object.` };
      continue;
    }
    const result = schema.safeParse(parsed);
    if (result.success) return { data: result.data, provider: res.provider, model: res.model };
    issues = result.error.issues
      .slice(0, 5)
      .map((x) => `${x.path.join('.')}: ${x.message}`)
      .join('; ');
    opts.log?.({ event: 'ai_schema_error', provider: res.provider, model: res.model, attempt: i, issues: issueCodes(result.error) });
    request = {
      ...req,
      user: `${req.user}\n\nYour previous answer did not match the schema (${issues}). Return ONLY a corrected JSON object.`,
    };
  }
  throw new SchemaError(issues);
}
