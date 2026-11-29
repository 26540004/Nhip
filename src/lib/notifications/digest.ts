/**
 * Local morning brief / evening review / deadline reminders (pure).
 *
 * Used by the free, self-signed iPhone build: a free Apple ID can't use Apple Push, so what
 * push-dispatch normally sends from the server is scheduled on the phone instead. Content is
 * computed from the data the app has at scheduling time and refreshed every time the app opens
 * or the data changes. iOS keeps at most 64 pending notifications per app, so this stays small
 * (see DIGEST_BUDGET) next to the block reminders.
 */
import { vi } from '../../i18n/vi';
import type { QuietHours } from '../time/slots';
import { addDaysToKey, dateKeyOf, hhmmToMinutes, type Instant, localToInstant, MINUTE } from '../time/tz';
import { type LocalReminder, quietEndIfInside } from './local';

export const DIGEST_DAYS = 5; // 5 mornings + 5 evenings
export const DEADLINE_MAX = 8;
export const DIGEST_BUDGET = DIGEST_DAYS * 2 + DEADLINE_MAX + 1; // + the re-install reminder → blocks keep 45 of 64
/** A free Apple ID signs apps for 7 days only. */
export const FREE_SIGNING_DAYS = 7;

export interface DigestTask {
  id: string;
  title: string;
  deadline_at: string | null;
  status: string;
}
export interface DigestBlock {
  start: Instant;
  status: string;
  taskDone?: boolean;
}
export interface DigestSettings {
  morningEnabled: boolean;
  morningTime: string; // 'HH:MM[:SS]'
  eveningEnabled: boolean;
  eveningTime: string;
  deadlineOffsetsMinutes: readonly number[];
  quietHours: QuietHours | null;
}

const open = (t: DigestTask) => t.status !== 'done' && t.status !== 'dropped';

function offsetLabel(min: number): string {
  if (min % 1440 === 0) return `${min / 1440} ngày`;
  if (min % 60 === 0) return `${min / 60} giờ`;
  return `${min} phút`;
}

export function desiredDigests(input: {
  now: Instant;
  tz: string;
  tasks: readonly DigestTask[];
  blocks: readonly DigestBlock[];
  settings: DigestSettings;
  /** Free build: when this install stops opening (build time + 7 days). */
  expiresAt?: Instant | null;
}): LocalReminder[] {
  const { now, tz, tasks, blocks, settings: s } = input;
  const out: LocalReminder[] = [];
  const today = dateKeyOf(now, tz);
  const t = vi.notifications;

  for (let d = 0; d <= DIGEST_DAYS; d++) {
    const day = addDaysToKey(today, d);
    const dayStart = localToInstant(day, 0, tz);
    const dayEnd = localToInstant(addDaysToKey(day, 1), 0, tz);
    if (s.morningEnabled) {
      const at = localToInstant(day, hhmmToMinutes(s.morningTime.slice(0, 5)), tz);
      if (at > now) {
        const nBlocks = blocks.filter(
          (b) => !b.taskDone && (b.status === 'accepted' || b.status === 'synced') && b.start >= dayStart && b.start < dayEnd,
        ).length;
        const nDue = tasks.filter(
          (x) => open(x) && x.deadline_at && Date.parse(x.deadline_at) >= dayStart && Date.parse(x.deadline_at) < dayEnd,
        ).length;
        out.push({
          id: `digest:morning:${day}`,
          fireAt: at,
          title: t.morningTitle,
          body: t.morningBody(nBlocks, nDue),
          data: { blockId: '', taskId: '', url: 'nhip://brief' },
        });
      }
    }
    if (s.eveningEnabled) {
      const at = localToInstant(day, hhmmToMinutes(s.eveningTime.slice(0, 5)), tz);
      if (at > now)
        out.push({
          id: `digest:evening:${day}`,
          fireAt: at,
          title: t.eveningTitle,
          body: t.eveningBody,
          data: { blockId: '', taskId: '', url: 'nhip://review' },
        });
    }
  }

  const deadlines: LocalReminder[] = [];
  for (const task of tasks) {
    if (!open(task) || !task.deadline_at) continue;
    const due = Date.parse(task.deadline_at);
    if (!(due > now)) continue;
    for (const off of s.deadlineOffsetsMinutes) {
      let at = due - off * MINUTE;
      if (at <= now) continue;
      if (s.quietHours) {
        const qe = quietEndIfInside(at, s.quietHours, tz);
        if (qe != null) at = Math.min(qe, due - MINUTE);
      }
      // Id carries the deadline so a moved deadline re-schedules.
      deadlines.push({
        id: `deadline:${task.id}:${off}:${due}`,
        fireAt: at,
        title: t.deadlineTitle(task.title),
        body: t.deadlineBody(offsetLabel(off)),
        data: { blockId: '', taskId: task.id, url: `nhip://task/${task.id}` },
      });
    }
  }
  deadlines.sort((a, b) => a.fireAt - b.fireAt || a.id.localeCompare(b.id));
  const digests = out.sort((a, b) => a.fireAt - b.fireAt).slice(0, DIGEST_DAYS * 2);
  const expiry: LocalReminder[] = [];
  if (input.expiresAt) {
    let at = input.expiresAt - 24 * 60 * MINUTE;
    if (s.quietHours) at = quietEndIfInside(at, s.quietHours, tz) ?? at;
    if (at > now && at < input.expiresAt)
      expiry.push({
        id: `digest:expiry:${input.expiresAt}`,
        fireAt: at,
        title: t.expiryTitle,
        body: t.expiryBody,
        data: { blockId: '', taskId: '', url: 'nhip://' },
      });
  }
  return [...digests, ...deadlines.slice(0, DEADLINE_MAX), ...expiry];
}
