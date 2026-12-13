/**
 * ai-key core (pure; shared by the Edge Function and Jest): does a Gemini key look right, and
 * what does Google's answer to one tiny request say about it?
 */
import type { ProviderHealth } from './ai-provider.ts';

/** Gemini keys: "AIza…" (classic) or "AQ.…" (AI Studio, 2026). Letters, digits, . _ - only. */
export const KEY_SHAPE = /^[A-Za-z0-9._-]{20,200}$/;

export type KeyVerdict =
  { ok: true } | { ok: false; code: 'key_invalid' | 'key_no_free_tier' | 'key_denied' | 'ai_busy'; reason: string | null };

/**
 * Any answer, or "free quota used up" (429), proves the key works. Otherwise the clearest
 * refusal wins: free tier unavailable, then a bad key, then any other refusal; busy or silent
 * models (5xx, timeout) mean we cannot tell yet.
 */
export function judgeKeyCheck(results: readonly Pick<ProviderHealth, 'ok' | 'status' | 'reason'>[]): KeyVerdict {
  if (results.some((r) => r.ok || r.status === 429)) return { ok: true };
  const refused = results.filter((r) => r.status != null && r.status >= 400 && r.status < 500);
  const reasonOf = (code: string) => refused.find((r) => r.reason === code)?.reason ?? null;
  if (reasonOf('FREE_TIER_UNAVAILABLE')) return { ok: false, code: 'key_no_free_tier', reason: 'FREE_TIER_UNAVAILABLE' };
  const invalid = refused.find((r) => r.status === 400 || r.status === 401 || r.reason === 'API_KEY_INVALID');
  if (invalid) return { ok: false, code: 'key_invalid', reason: invalid.reason };
  if (refused.length) return { ok: false, code: 'key_denied', reason: refused[0]!.reason };
  return { ok: false, code: 'ai_busy', reason: null };
}
