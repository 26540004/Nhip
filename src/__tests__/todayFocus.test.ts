/** Today, calm version: which task is the focal one, the quick list, what comes next. */
import type { Task } from '../lib/api/types';
import { dayRoom, pickFocus, pruneSnoozes, quickTasks, upcoming, type DayBlock, type NextItem } from '../lib/today/focus';
import { at, mins } from './fixtures';

const DAY = '2026-12-11';
const NOW = at(DAY, '11:52');

function task(p: Partial<Task> & Pick<Task, 'id'>): Task {
  return {
    user_id: 'u',
    space: 'study',
    collection_id: null,
    parent_task_id: null,
    title: p.id,
    description: null,
    deadline_at: null,
    estimate_minutes: null,
    priority: 2,
    priority_reason: null,
    status: 'todo',
    source: 'manual',
    source_note_id: null,
    needs_parse: false,
    sort_order: 0,
    completed_at: null,
    actual_minutes: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...p,
  } as Task;
}

const block = (id: string, taskId: string, start: string, end: string): DayBlock => ({
  id,
  taskId,
  start: at(DAY, start),
  end: at(DAY, end),
});

describe('pickFocus', () => {
  const email = task({ id: 'email', estimate_minutes: 10 });
  const meeting = task({ id: 'meeting', space: 'work' });
  const report = task({ id: 'report', priority: 1, deadline_at: new Date(at(DAY, '17:00')).toISOString() });
  const base = { now: NOW, tasks: [email, meeting, report], unscheduled: [report], snoozed: {} };

  it('shows the block running now', () => {
    const f = pickFocus({ ...base, blocks: [block('b1', 'email', '11:50', '12:00'), block('b2', 'meeting', '13:00', '14:00')] });
    expect(f).toMatchObject({ kind: 'now', task: { id: 'email' }, block: { id: 'b1' } });
  });

  it('a started task wins over the calendar', () => {
    const doing = task({ id: 'doing', status: 'doing', updated_at: '2026-12-11T04:00:00Z' });
    const f = pickFocus({ ...base, tasks: [...base.tasks, doing], blocks: [block('b1', 'email', '11:50', '12:00')] });
    expect(f).toMatchObject({ kind: 'doing', task: { id: 'doing' }, block: null });
  });

  it('then a block starting within the hour, then the best unscheduled task', () => {
    expect(pickFocus({ ...base, blocks: [block('b2', 'meeting', '12:30', '13:00')] })).toMatchObject({
      kind: 'soon',
      task: { id: 'meeting' },
    });
    expect(pickFocus({ ...base, blocks: [block('b2', 'meeting', '13:30', '14:00')] })).toMatchObject({
      kind: 'suggest',
      task: { id: 'report' },
      block: null,
    });
  });

  it('skips snoozed and finished tasks', () => {
    const blocks = [block('b1', 'email', '11:50', '12:00')];
    expect(pickFocus({ ...base, blocks, snoozed: { email: NOW + mins(30) } })).toMatchObject({ task: { id: 'report' } });
    expect(pickFocus({ ...base, blocks, snoozed: { email: NOW - 1 } })).toMatchObject({ task: { id: 'email' } });
    const done = task({ id: 'email', status: 'done' });
    expect(pickFocus({ ...base, tasks: [done, meeting, report], blocks })).toMatchObject({ task: { id: 'report' } });
  });

  it('suggests overdue before high priority', () => {
    const overdue = task({ id: 'late', priority: 3, deadline_at: new Date(at(DAY, '09:00')).toISOString() });
    const f = pickFocus({ ...base, tasks: [report, overdue], blocks: [], unscheduled: [report, overdue] });
    expect(f?.task.id).toBe('late');
  });

  it('nothing to do → null', () => {
    expect(pickFocus({ now: NOW, tasks: [], blocks: [], unscheduled: [], snoozed: {} })).toBeNull();
  });
});

describe('quickTasks (Làm ngay)', () => {
  it('keeps open tasks of 15 minutes or less, most urgent first, without the excluded ones', () => {
    const tasks = [
      task({ id: 'a', estimate_minutes: 10 }),
      task({ id: 'b', estimate_minutes: 15, priority: 1 }),
      task({ id: 'c', estimate_minutes: 20 }),
      task({ id: 'd', estimate_minutes: null }),
      task({ id: 'e', estimate_minutes: 5, status: 'done' }),
      task({ id: 'f', estimate_minutes: 5 }),
      task({ id: 'g', estimate_minutes: 10, parent_task_id: 'a' }),
    ];
    const q = quickTasks(tasks, { now: NOW, exclude: new Set(['f']), max: 3 });
    expect(q.items.map((t) => t.id)).toEqual(['b', 'a']);
    expect(q.minutes).toBe(25);
    expect(q.count).toBe(2);
  });

  it('caps the list but reports how many there are', () => {
    const tasks = Array.from({ length: 5 }, (_, i) => task({ id: `t${i}`, estimate_minutes: 5 }));
    const q = quickTasks(tasks, { now: NOW, exclude: new Set(), max: 3 });
    expect(q.items).toHaveLength(3);
    expect(q.count).toBe(5);
    expect(q.minutes).toBe(15);
  });
});

describe('upcoming (Tiếp theo)', () => {
  const item = (id: string, start: string, end: string): NextItem => ({
    id,
    kind: 'block',
    title: id,
    start: at(DAY, start),
    end: at(DAY, end),
    space: 'work',
    taskId: id,
  });
  it('lists what is still ahead or running, earliest first, without the focal block', () => {
    const items = [
      item('late', '15:00', '16:00'),
      item('past', '08:00', '09:00'),
      item('running', '11:30', '12:30'),
      item('focus', '11:50', '12:00'),
      item('next', '13:00', '14:00'),
    ];
    expect(upcoming(items, { now: NOW, excludeIds: new Set(['focus']) }).map((i) => i.id)).toEqual(['running', 'next', 'late']);
    expect(upcoming(items, { now: NOW, max: 1 }).map((i) => i.id)).toEqual(['running']);
  });
});

describe('dayRoom', () => {
  it('adds up free time and overload across spaces with a capacity', () => {
    expect(
      dayRoom([
        { maxMinutes: 240, usedMinutes: 60 },
        { maxMinutes: 120, usedMinutes: 160 },
        { maxMinutes: 0, usedMinutes: 0 },
      ]),
    ).toEqual({ free: 180, over: 40 });
  });
});

it('pruneSnoozes drops ended snoozes', () => {
  expect(pruneSnoozes({ a: NOW + 1, b: NOW - 1 }, NOW)).toEqual({ a: NOW + 1 });
});
