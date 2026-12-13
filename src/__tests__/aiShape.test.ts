/**
 * 13/12/2026: a lighter Gemini model answered Quick Add with a bare array of tasks instead of
 * { "tasks": [...] }; the schema rejected it and a new user saw "AI tạm thời không phản hồi".
 * Every AI answer schema now takes the bare list (or a single item) and still checks each item.
 */
import { wrapBareList } from '../../supabase/functions/_shared/ai-shape.ts';
import { AiLearn } from '../../supabase/functions/_shared/learn-style-core.ts';
import { AiExtractResponse } from '../../supabase/functions/_shared/note-ai-core.ts';
import { AiParseResponse } from '../../supabase/functions/_shared/parse-task-core.ts';
import { AiPlanResponse } from '../../supabase/functions/_shared/propose-plan-core.ts';
import { AiSplit } from '../../supabase/functions/_shared/split-task-core.ts';

describe('bare lists from lighter models', () => {
  const wrap = wrapBareList('steps', 'title');

  it('puts a bare list or a single item back under its key, leaves the rest alone', () => {
    expect(wrap([{ title: 'a' }])).toEqual({ steps: [{ title: 'a' }] });
    expect(wrap({ title: 'a' })).toEqual({ steps: [{ title: 'a' }] });
    expect(wrap({ steps: [] })).toEqual({ steps: [] });
    expect(wrap({ other: 1 })).toEqual({ other: 1 });
    expect(wrap(null)).toBeNull();
    expect(wrap('text')).toBe('text');
  });

  const task = { title: 'Gửi báo cáo tuần', space: 'work', priority: 2 };
  const cases: [string, { safeParse(v: unknown): { success: boolean } }, unknown][] = [
    ['Quick Add', AiParseResponse, task],
    ['note → tasks', AiExtractResponse, task],
    ['split task', AiSplit, { title: 'Đọc chương 1', estimate_minutes: 30 }],
    ['learn style', AiLearn, { short: 'mmt', meaning: 'Mạng máy tính' }],
    ['propose plan', AiPlanResponse, { task: 't1', start: '2026-12-14T09:00:00+07:00', end: '2026-12-14T10:00:00+07:00' }],
  ];

  it.each(cases)('%s: accepts the list with or without its wrapper', (_name, schema, item) => {
    expect(schema.safeParse([item]).success).toBe(true);
    expect(schema.safeParse(item).success).toBe(true);
  });

  it.each(cases)('%s: items are still checked one by one', (_name, schema) => {
    expect(schema.safeParse([{ nope: true }]).success).toBe(false);
    expect(schema.safeParse('not json').success).toBe(false);
  });
});
