/**
 * parse-task — Vietnamese natural-language Quick Add → structured task previews.
 *
 * POST { text, image? } with the user's JWT. `image` = { mime_type, data (base64) }: a picture the user
 * chose to have read (screenshot from Ghi nhanh / Thêm nhanh); `text` is then their note and may be empty.
 * Responses:
 *  200 { tasks: ParsedTask[], url, provider } — with a picture, tasks may be [] (nothing to do in it)
 *  401 unauthorized · 400 bad_request · 403 privacy_mode (pictures never go to AI in privacy mode)
 *  429 ai_quota · 503 ai_unavailable (client saves to inbox as "Chưa phân tích")
 *
 * Service call (service key or cron token, e.g. `select invoke_edge_function('parse-task','{}')`):
 * AI health check → 200 { ok, results: [{ provider, model, ok, status, reason, ms }] }. One tiny
 * request per configured model (or per id in an optional { models: [...] }), no user data;
 * only status and error codes come back. With { sample: "<made-up Quick Add text>" } each model
 * parses that sample instead and the answer shows whether its raw JSON passes the schema
 * (issues = paths and codes) — for checking a model, never with real user text.
 *
 * Privacy: the text typed into Quick Add is a task title, which privacy mode allows
 * (titles, durations, deadlines, times). A picture is content, so privacy mode refuses it.
 * Note content is never read here. Content (text or picture) is never logged or stored.
 */
import { AIError, checkProviders, generateStructured, isModelId, probeStructured, SchemaError } from '../_shared/ai-provider.ts';
import { loadHabits } from '../_shared/habits-store.ts';
import { aiProviders, aiProvidersFor, consumeAiCall, getUser, isServiceCall } from '../_shared/context.ts';
import { corsHeaders, errorResponse, json, log } from '../_shared/http.ts';
import {
  AiParseImageResponse,
  AiParseResponse,
  buildPrompt,
  type CollectionRef,
  extractUrl,
  finalizeParse,
  ParseTaskRequest,
} from '../_shared/parse-task-core.ts';
import { formatIsoTz } from '../_shared/vi-parse.ts';

const FN = 'parse-task';
const WEEKDAYS_VI = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return errorResponse('bad_request', 405);

  const started = Date.now();
  if (await isServiceCall(req)) {
    let models: string[] = [];
    let sample = '';
    try {
      const b = (await req.json()) as { models?: unknown; sample?: unknown } | null;
      if (Array.isArray(b?.models)) models = b.models.filter(isModelId).slice(0, 8);
      if (typeof b?.sample === 'string') sample = b.sample.trim().slice(0, 300);
    } catch {
      /* no body: check the configured models */
    }
    if (sample) {
      const tz = 'Asia/Ho_Chi_Minh';
      const now = Date.now();
      const prompt = buildPrompt({
        text: sample,
        nowIso: formatIsoTz(now, tz),
        weekdayVi: '',
        tz,
        collections: [],
        officeHoursSummary: 'không có',
      });
      const results = await probeStructured(aiProviders(models), AiParseResponse, prompt, { timeoutMs: 20_000 });
      log(FN, { event: 'probe', models: results.length, ok: results.filter((r) => r.ok).length, ms: Date.now() - started });
      return json({ ok: results.some((r) => r.ok), results });
    }
    const results = await checkProviders(aiProviders(models), { timeoutMs: 15_000, log: (e) => log(FN, { ...e, health: true }) });
    const ok = results.some((r) => r.ok);
    log(FN, { event: 'health', ok, models: results.length, ms: Date.now() - started });
    return json({ ok, results });
  }
  const auth = await getUser(req);
  if (!auth) return errorResponse('unauthorized', 401);
  const { user, db } = auth;

  let body: ParseTaskRequest;
  try {
    const parsed = ParseTaskRequest.safeParse(await req.json());
    if (!parsed.success) return errorResponse('bad_request', 400, parsed.error.issues[0]?.message);
    body = parsed.data;
  } catch {
    return errorResponse('bad_request', 400, 'invalid JSON');
  }

  const [profileRes, colsRes, hoursRes] = await Promise.all([
    db.from('profiles').select('timezone, ai_privacy_mode').eq('id', user.id).single(),
    db.from('collections').select('id, name, space').eq('archived', false),
    db.from('work_hours').select('weekday, start_time, end_time, enabled').order('weekday'),
  ]);
  const tz: string = profileRes.data?.timezone ?? 'Asia/Ho_Chi_Minh';
  const collections = (colsRes.data ?? []) as CollectionRef[];
  const hours = (hoursRes.data ?? []) as { weekday: number; start_time: string; end_time: string; enabled: boolean }[];
  const enabled = hours.filter((h) => h.enabled);
  const officeHoursSummary = enabled.length
    ? enabled.map((h) => `${WEEKDAYS_VI[h.weekday]} ${h.start_time.slice(0, 5)}–${h.end_time.slice(0, 5)}`).join(', ')
    : 'không có';

  if (body.image && profileRes.data?.ai_privacy_mode) return errorResponse('privacy_mode', 403);

  const { providers, source } = await aiProvidersFor(user.id);
  if (providers.length === 0) return errorResponse(source === 'none' ? 'ai_no_key' : 'ai_unavailable', source === 'none' ? 403 : 503);

  if (!(await consumeAiCall(user.id))) return errorResponse('ai_quota', 429);

  const now = Date.now();
  const { url, rest } = extractUrl(body.text);
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(now);
  const weekdayVi = WEEKDAYS_VI[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday)] ?? '';
  const habits = await loadHabits(db, tz, Boolean(profileRes.data?.ai_privacy_mode), now);
  const prompt = buildPrompt({
    text: rest || body.text,
    nowIso: formatIsoTz(now, tz),
    weekdayVi,
    tz,
    collections,
    officeHoursSummary,
    habitsText: habits.prompt('parse'),
    image: Boolean(body.image),
  });
  const image = body.image ? { mimeType: body.image.mime_type, base64: body.image.data } : undefined;

  try {
    const res = await generateStructured(
      providers,
      image ? AiParseImageResponse : AiParseResponse,
      { ...prompt, image },
      {
        // Parsing answers are short (1–3 s); a model that is still silent after 10 s is busy.
        // Reading a picture takes longer.
        timeoutMs: image ? 30_000 : 10_000,
        log: (e) => log(FN, e),
      },
    );
    const out = finalizeParse(res.data, { text: rest, now, tz, collections, url, provider: res.provider, alias: habits.alias });
    log(FN, {
      event: 'done',
      provider: res.provider,
      tasks: out.tasks.length,
      chars: body.text.length,
      image_kb: image ? Math.round((image.base64.length * 3) / 4 / 1024) : 0,
      ms: Date.now() - started,
    });
    return json(out);
  } catch (e) {
    const kind = e instanceof SchemaError ? 'schema' : e instanceof AIError ? `ai:${e.provider}:${e.status ?? 'net'}` : 'unknown';
    log(FN, { event: 'failed', kind, ms: Date.now() - started });
    return errorResponse('ai_unavailable', 503);
  }
});
