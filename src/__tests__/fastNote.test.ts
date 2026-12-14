import { quickNoteDoc, rowsFromParsed, splitQuickNote } from '../features/fast-note/note';
import { initialTimer, pause, sessionActive, start, DEFAULT_POMODORO } from '../features/pomodoro/logic';
import type { ParsedTask } from '../lib/api/types';
import { base64Bytes, splitDataUrl } from '../lib/media/util';

const AT = new Date(2026, 11, 14, 9, 5);

describe('Ghi nhanh → note', () => {
  it('first line is the title, the rest is the body (tidied)', () => {
    expect(splitQuickNote('\n  Họp nhóm đồ án  \nPhòng B2\n\n\n- mang laptop\n\n', AT)).toEqual({
      title: 'Họp nhóm đồ án',
      body: ['Phòng B2', '', '- mang laptop'],
    });
  });

  it('a long first line is cut for the title and kept whole in the body', () => {
    const line = 'x'.repeat(120);
    const { title, body } = splitQuickNote(line, AT);
    expect(title).toHaveLength(80);
    expect(title.endsWith('…')).toBe(true);
    expect(body).toEqual([line]);
  });

  it('only a picture: a dated title', () => {
    expect(splitQuickNote('  \n ', AT)).toEqual({ title: 'Ghi nhanh 09:05 14/12', body: [] });
  });

  it('the doc ends with a text line after the picture so typing can continue', () => {
    const doc = quickNoteDoc(['một', 'hai'], 'att-1');
    expect(doc.blocks.map((b) => b.type)).toEqual(['p', 'p', 'image', 'p']);
    expect(quickNoteDoc([], null).blocks).toHaveLength(1);
  });
});

describe('Ghi nhanh → tasks', () => {
  const task = (over: Partial<ParsedTask> = {}): ParsedTask => ({
    title: 'Nộp bài lab 3',
    space: 'study',
    space_uncertain: false,
    collection_id: 'c1',
    collection_name: 'Mạng',
    deadline_at: '2026-12-19T23:59:00+07:00',
    estimate_minutes: 180,
    priority: 1,
    priority_reason: 'Sắp đến hạn',
    subtasks: [
      { title: 'Đọc đề', estimate_minutes: 30 },
      { title: 'Làm bài', estimate_minutes: 150 },
    ],
    ...over,
  });

  it('top-level rows keep the AI fields; steps point at their parent', () => {
    let n = 0;
    const { rows, topIds } = rowsFromParsed([task(), task({ title: 'Ôn thi', subtasks: [] })], {
      subtasks: true,
      makeId: () => `id${++n}`,
    });
    expect(topIds).toEqual(['id1', 'id4']);
    expect(rows.map((r) => [r.id, r.parent_task_id ?? null, r.source])).toEqual([
      ['id1', null, 'quick_add'],
      ['id2', 'id1', 'ai_split'],
      ['id3', 'id1', 'ai_split'],
      ['id4', null, 'quick_add'],
    ]);
    expect(rows[0]).toMatchObject({ deadline_at: '2026-12-19T23:59:00+07:00', estimate_minutes: 180, priority: 1, collection_id: 'c1' });
    expect(rowsFromParsed([task()], { subtasks: false, makeId: () => 'x' }).rows).toHaveLength(1);
  });
});

describe('pictures for AI', () => {
  it('data URLs split into type and base64', () => {
    expect(splitDataUrl('data:image/jpeg;base64,QUJD')).toEqual({ mimeType: 'image/jpeg', base64: 'QUJD' });
    expect(splitDataUrl('blob:https://x/1')).toBeNull();
    expect(base64Bytes('QUJD')).toBe(3);
    expect(base64Bytes('QUI=')).toBe(2);
  });
});

describe('Pomodoro session (bubble shows the timer)', () => {
  it('only while a session is under way', () => {
    const s = DEFAULT_POMODORO;
    const t0 = initialTimer(s);
    expect(sessionActive(t0, s, 0)).toBe(false);
    const running = start(t0, 1000);
    expect(sessionActive(running, s, 1000)).toBe(true);
    expect(sessionActive(pause(running, 61_000), s, 90_000)).toBe(true);
  });
});
