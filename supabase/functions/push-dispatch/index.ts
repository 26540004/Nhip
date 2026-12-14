/**
 * push-dispatch — server-sent reminders (pg_cron every 5 minutes, service key only):
 *   - morning brief at the user's time        → opens /brief
 *   - evening review at the user's time       → opens /review
 *   - deadline reminders at each offset       → opens the task
 *   - web app only: "starting soon" before each accepted block (the iPhone app schedules these locally)
 * Delivered through Expo Push (iPhone app) and Web Push (installed web app, VAPID secrets).
 * Quiet hours postpone a notification to their end. Every notification is first recorded in
 * notification_log (unique per user + key) and only sent if that insert succeeded, so a
 * retried or overlapping run can never send a duplicate.
 */
import {
  type BriefBlock,
  type BriefTask,
  dueBlockStarts,
  type DueNotification,
  dueNotifications,
  type ReminderSettings,
} from '../_shared/brief-core.ts';
import { env, isServiceCall, serviceClient } from '../_shared/context.ts';
import { sendExpoPush, type PushMessage } from '../_shared/expo-push.ts';
import { generateVapidKeys, sendWebPush, type Subscription } from '../_shared/web-push.ts';
import { corsHeaders, errorResponse, json, log } from '../_shared/http.ts';
import type { Weekday } from '../_shared/planning/tz.ts';

const FN = 'push-dispatch';

type Vapid = { publicKey: string; privateKey: string; subject: string };
type KeyRow = { public_key: string; private_key: string };

/**
 * VAPID keys: the VAPID_* function secrets when set; otherwise the pair this function made on its
 * first run (private key in Vault, public key in app_config for the app). Never logged.
 */
async function vapidKeys(db: ReturnType<typeof serviceClient>): Promise<Vapid | null> {
  const subject = env('VAPID_SUBJECT') ?? env('WEB_APP_URL') ?? '';
  if (!/^(https:|mailto:)/.test(subject)) return null;
  const pub = env('VAPID_PUBLIC_KEY');
  const priv = env('VAPID_PRIVATE_KEY');
  if (pub && priv) return { publicKey: pub, privateKey: priv, subject };
  const read = async () => ((await db.rpc('read_vapid_keys')).data as KeyRow[] | null)?.[0] ?? null;
  const stored = await read();
  if (stored) return { publicKey: stored.public_key, privateKey: stored.private_key, subject };
  const made = await generateVapidKeys();
  const saved = await db.rpc('store_vapid_keys', { p_public: made.publicKey, p_private: made.privateKey });
  if (saved.error) {
    log(FN, { event: 'vapid_store_failed' });
    return null;
  }
  if (saved.data === made.publicKey) {
    log(FN, { event: 'vapid_created' });
    return { ...made, subject };
  }
  // Another run stored its pair first: use that one.
  const other = await read();
  return other ? { publicKey: other.public_key, privateKey: other.private_key, subject } : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!(await isServiceCall(req))) return errorResponse('unauthorized', 401);

  const db = serviceClient();
  const now = Date.now();
  const { data: tokens } = await db.from('push_tokens').select('user_id, expo_push_token');
  const { data: subs } = await db.from('web_push_subscriptions').select('id, user_id, endpoint, p256dh, auth');
  const byUser = new Map<string, string[]>();
  for (const t of tokens ?? []) byUser.set(t.user_id, [...(byUser.get(t.user_id) ?? []), t.expo_push_token]);
  const webByUser = new Map<string, (Subscription & { id: string })[]>();
  for (const w of subs ?? []) {
    webByUser.set(w.user_id, [...(webByUser.get(w.user_id) ?? []), w]);
    if (!byUser.has(w.user_id)) byUser.set(w.user_id, []);
  }
  const vapid = (await vapidKeys(db)) ?? { publicKey: '', privateKey: '', subject: '' };
  const webReady = Boolean(vapid.publicKey && vapid.privateKey);
  // Local end-to-end tests only (a fake push service); unset in production.
  const extraOrigins = (env('WEB_PUSH_TEST_ORIGIN') ?? '').split(',').filter(Boolean);
  const goneWeb: string[] = [];

  let total = 0;
  const invalidAll: string[] = [];
  for (const [userId, userTokens] of byUser) {
    const [profile, settings, tasks, blocks, capacity] = await Promise.all([
      db.from('profiles').select('timezone').eq('id', userId).maybeSingle(),
      db
        .from('reminder_settings')
        .select(
          'morning_brief_time, evening_review_time, morning_brief_enabled, evening_review_enabled, deadline_offsets_minutes, start_offset_minutes, quiet_start, quiet_end',
        )
        .eq('user_id', userId)
        .maybeSingle(),
      db
        .from('tasks')
        .select('id, title, space, priority, status, deadline_at, estimate_minutes, parent_task_id, created_at, completed_at')
        .eq('user_id', userId)
        .or(`status.in.(todo,doing),completed_at.gte.${new Date(now - 2 * 86_400_000).toISOString()}`),
      db
        .from('task_blocks')
        .select('id, task_id, start_at, end_at, status')
        .eq('user_id', userId)
        .in('status', ['accepted', 'synced', 'conflict'])
        .gt('end_at', new Date(now - 2 * 86_400_000).toISOString())
        .lt('start_at', new Date(now + 10 * 86_400_000).toISOString()),
      db.from('capacity_settings').select('space, weekday, max_focus_minutes').eq('user_id', userId),
    ]);
    if (!settings.data) continue;

    const tz = profile.data?.timezone ?? 'Asia/Ho_Chi_Minh';
    const web = webReady ? (webByUser.get(userId) ?? []) : [];
    const r = settings.data as ReminderSettings & { start_offset_minutes?: number };
    const due: DueNotification[] = dueNotifications({
      now,
      tz,
      tasks: (tasks.data ?? []) as BriefTask[],
      blocks: (blocks.data ?? []) as BriefBlock[],
      capacity: (capacity.data ?? []).map((c) => ({ space: c.space, weekday: c.weekday as Weekday, maxFocusMinutes: c.max_focus_minutes })),
      settings: r,
    });
    // Web app only: it has no local notifications.
    const webOnly = web.length
      ? dueBlockStarts({
          now,
          tz,
          tasks: (tasks.data ?? []) as BriefTask[],
          blocks: (blocks.data ?? []) as BriefBlock[],
          startOffsetMinutes: r.start_offset_minutes ?? 10,
          quiet: r.quiet_start && r.quiet_end ? { start: r.quiet_start.slice(0, 5), end: r.quiet_end.slice(0, 5) } : null,
        })
      : [];
    const all = [...due, ...webOnly];
    if (all.length === 0) continue;

    // Claim each notification first (unique key) — only send the ones we claimed.
    const { data: claimed } = await db
      .from('notification_log')
      .upsert(
        all.map((n) => ({ user_id: userId, dedupe_key: n.key, kind: n.kind, payload_json: { url: n.url } })),
        { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true },
      )
      .select('dedupe_key');
    const claimedKeys = new Set((claimed ?? []).map((c) => c.dedupe_key));
    const mine = all.filter((n) => claimedKeys.has(n.key));
    const messages: PushMessage[] = mine
      .filter((n) => n.kind !== 'block_start')
      .flatMap((n) =>
        userTokens.map((to) => ({ to, title: n.title, body: n.body, data: { url: n.url, kind: n.kind }, sound: 'default' as const })),
      );
    if (!messages.length && !(web.length && mine.length)) continue;
    try {
      if (messages.length) {
        const res = await sendExpoPush(messages, { accessToken: env('EXPO_ACCESS_TOKEN') });
        total += res.sent;
        invalidAll.push(...res.invalidTokens);
      }
      for (const n of mine) {
        for (const w of web) {
          // One device failing must not re-send to the others on the next run.
          const res = await sendWebPush(w, { title: n.title, body: n.body, url: n.url, tag: n.key }, vapid, { extraOrigins }).catch(
            () => null,
          );
          if (res?.ok) total++;
          else if (res?.gone) goneWeb.push(w.id);
          else log(FN, { event: 'web_push_failed', status: res?.status ?? 0 });
        }
      }
    } catch (e) {
      // Release the claims so the next run retries.
      await db
        .from('notification_log')
        .delete()
        .eq('user_id', userId)
        .in('dedupe_key', [...claimedKeys]);
      log(FN, { event: 'send_failed', message: e instanceof Error ? e.message.slice(0, 120) : 'unknown' });
    }
  }
  if (invalidAll.length) await db.from('push_tokens').delete().in('expo_push_token', invalidAll);
  if (goneWeb.length)
    await db
      .from('web_push_subscriptions')
      .delete()
      .in('id', [...new Set(goneWeb)]);
  log(FN, { event: 'done', users: byUser.size, sent: total, pruned: invalidAll.length + goneWeb.length });
  return json({ users: byUser.size, sent: total, pruned: invalidAll.length + goneWeb.length });
});
