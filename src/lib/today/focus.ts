/**
 * Today, calm version: one thing to look at ("Bây giờ"), small things to clear ("Làm ngay"),
 * what comes next ("Tiếp theo"). Pure selection logic, unit-tested; the screen only draws it.
 */
import type { Space, Task } from '../api/types';

export const SOON_MINUTES = 60;
/** "Làm ngay": open tasks this short or shorter. */
export const QUICK_MAX_MINUTES = 15;
export const SNOOZE_MINUTES = 30;

const MIN = 60_000;

export type FocusKind = 'doing' | 'now' | 'soon' | 'suggest';

export interface DayBlock {
  id: string;
  taskId: string;
  start: number;
  end: number;
}

export interface FocusItem {
  kind: FocusKind;
  task: Task;
  block: DayBlock | null;
}

export interface NextItem {
  id: string;
  kind: 'block' | 'class' | 'external';
  title: string;
  start: number;
  end: number;
  space: Space | null;
  taskId: string | null;
}

const isOpen = (t: Task) => (t.status === 'todo' || t.status === 'doing') && t.parent_task_id == null;
const snoozedNow = (snoozed: Readonly<Record<string, number>>, id: string, now: number) => (snoozed[id] ?? 0) > now;

/** Overdue first, then most important, then earliest deadline, then oldest. */
export function bySuggestion(now: number) {
  return (a: Task, b: Task): number => {
    const da = a.deadline_at ? Date.parse(a.deadline_at) : Number.POSITIVE_INFINITY;
    const db = b.deadline_at ? Date.parse(b.deadline_at) : Number.POSITIVE_INFINITY;
    const oa = da < now ? 0 : 1;
    const ob = db < now ? 0 : 1;
    if (oa !== ob) return oa - ob;
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (da !== db) return da - db;
    return a.created_at.localeCompare(b.created_at);
  };
}

/**
 * The single focal item: a task already started, else the block running now, else a block
 * starting within the hour, else the best unscheduled task for today. Snoozed tasks
 * ("Để sau") are skipped until their snooze ends.
 */
export function pickFocus(input: {
  now: number;
  tasks: readonly Task[];
  blocks: readonly DayBlock[];
  unscheduled: readonly Task[];
  snoozed: Readonly<Record<string, number>>;
}): FocusItem | null {
  const { now, tasks, blocks, unscheduled, snoozed } = input;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const usable = (t: Task | undefined): t is Task => !!t && isOpen(t) && !snoozedNow(snoozed, t.id, now);
  const sorted = [...blocks].sort((a, b) => a.start - b.start);
  const blockNow = (taskId: string) => sorted.find((b) => b.taskId === taskId && b.start <= now && now < b.end) ?? null;

  const doing = tasks.filter((t) => t.status === 'doing' && usable(t)).sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
  if (doing) return { kind: 'doing', task: doing, block: blockNow(doing.id) };

  for (const b of sorted) {
    const t = byId.get(b.taskId);
    if (b.start <= now && now < b.end && usable(t)) return { kind: 'now', task: t, block: b };
  }
  for (const b of sorted) {
    const t = byId.get(b.taskId);
    if (b.start > now && b.start - now <= SOON_MINUTES * MIN && usable(t)) return { kind: 'soon', task: t, block: b };
  }
  const best = unscheduled.filter(usable).sort(bySuggestion(now))[0];
  return best ? { kind: 'suggest', task: best, block: null } : null;
}

/**
 * "Làm ngay": open tasks of ≤ 15 minutes that are not the focal one and not already planned
 * for later today. Returns up to `max` and the total time they need.
 */
export function quickTasks(
  tasks: readonly Task[],
  opts: { now: number; exclude: ReadonlySet<string>; max?: number },
): { items: Task[]; count: number; minutes: number } {
  const all = tasks
    .filter(
      (t) =>
        isOpen(t) &&
        !opts.exclude.has(t.id) &&
        t.estimate_minutes != null &&
        t.estimate_minutes > 0 &&
        t.estimate_minutes <= QUICK_MAX_MINUTES,
    )
    .sort(bySuggestion(opts.now));
  const items = all.slice(0, opts.max ?? 3);
  return { items, count: all.length, minutes: items.reduce((s, t) => s + (t.estimate_minutes ?? 0), 0) };
}

/** "Tiếp theo": what is still ahead today (or running now), earliest first. */
export function upcoming(items: readonly NextItem[], opts: { now: number; excludeIds?: ReadonlySet<string>; max?: number }): NextItem[] {
  return items
    .filter((i) => i.end > opts.now && !opts.excludeIds?.has(i.id))
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .slice(0, opts.max ?? 3);
}

/** Free and over-booked minutes left today across the spaces that have a capacity. */
export function dayRoom(loads: readonly { maxMinutes: number; usedMinutes: number }[]): { free: number; over: number } {
  let free = 0;
  let over = 0;
  for (const l of loads) {
    if (l.maxMinutes <= 0 && l.usedMinutes <= 0) continue;
    free += Math.max(0, l.maxMinutes - l.usedMinutes);
    over += Math.max(0, l.usedMinutes - l.maxMinutes);
  }
  return { free, over };
}

/** Drops snoozes that have ended (keeps the persisted map small). */
export function pruneSnoozes(snoozed: Readonly<Record<string, number>>, now: number): Record<string, number> {
  return Object.fromEntries(Object.entries(snoozed).filter(([, until]) => until > now));
}
