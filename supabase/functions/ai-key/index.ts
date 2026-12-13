/**
 * ai-key — the signed-in user's own Gemini key (Cài đặt › Khoá AI của bạn).
 *
 * POST { key } → the key is tried once on Google with a tiny request (no user data). When Google
 *   answers (or only says the free quota is used up), the key is stored in Vault
 *   (store_user_ai_key) and the answer is 200 { ok: true, last4 }. Otherwise:
 *   400 bad_request (does not look like a key) · 422 key_invalid · 422 key_no_free_tier ·
 *   422 key_denied { reason } · 503 ai_busy (Google is busy: try again later).
 * DELETE → the key is removed from Vault. 200 { ok: true }
 *
 * The key is never logged, never returned and never sent anywhere but Google.
 */
import { checkProviders } from '../_shared/ai-provider.ts';
import { geminiChain, getUser, serviceClient } from '../_shared/context.ts';
import { corsHeaders, errorResponse, json, log } from '../_shared/http.ts';
import { judgeKeyCheck, KEY_SHAPE } from '../_shared/ai-key-core.ts';

const FN = 'ai-key';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST' && req.method !== 'DELETE') return errorResponse('bad_request', 405);
  const auth = await getUser(req);
  if (!auth) return errorResponse('unauthorized', 401);
  const svc = serviceClient();

  if (req.method === 'DELETE') {
    const { error } = await svc.rpc('delete_user_ai_key', { p_user: auth.user.id });
    if (error) return errorResponse('internal', 500);
    log(FN, { event: 'removed' });
    return json({ ok: true });
  }

  let key = '';
  try {
    const body = (await req.json()) as { key?: unknown } | null;
    key = typeof body?.key === 'string' ? body.key.trim() : '';
  } catch {
    return errorResponse('bad_request', 400, 'invalid JSON');
  }
  if (!KEY_SHAPE.test(key)) return errorResponse('bad_request', 400, 'not a key');

  // The two quickest models are enough to know whether Google accepts the key.
  const results = await checkProviders(geminiChain(key).slice(0, 2), { timeoutMs: 15_000 });
  const verdict = judgeKeyCheck(results);
  log(FN, {
    event: verdict.ok ? 'checked' : 'rejected',
    result: verdict.ok ? 'ok' : verdict.code,
    reason: verdict.ok ? null : verdict.reason,
  });
  if (!verdict.ok) {
    return json({ error: verdict.code, ...(verdict.reason ? { reason: verdict.reason } : {}) }, verdict.code === 'ai_busy' ? 503 : 422);
  }

  const last4 = key.slice(-4);
  const { error } = await svc.rpc('store_user_ai_key', { p_user: auth.user.id, p_key: key, p_last4: last4 });
  if (error) return errorResponse('internal', 500);
  log(FN, { event: 'saved' });
  return json({ ok: true, last4 });
});
