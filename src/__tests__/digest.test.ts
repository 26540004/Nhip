import { DEADLINE_MAX, DIGEST_BUDGET, desiredDigests } from '../lib/notifications/digest';
import { IOS_PENDING_LIMIT } from '../lib/notifications/local';

const TZ = 'Asia/Ho_Chi_Minh';
// Sunday 2026-11-29 08:00 local (01:00Z)
const NOW = Date.parse('2026-11-29T01:00:00Z');
const settings = {
  morningEnabled: true,
  morningTime: '07:00:00',
  eveningEnabled: true,
  eveningTime: '21:30',
  deadlineOffsetsMinutes: [10080, 1440],
  quietHours: { start: '23:00', end: '06:30' },
};
const at = (iso: string) => Date.parse(iso);

describe('local brief / review / deadline reminders (free build)', () => {
  it('schedules 5 evenings and the next mornings, skipping times already past', () => {
    const out = desiredDigests({ now: NOW, tz: TZ, tasks: [], blocks: [], settings });
    const mornings = out.filter((r) => r.id.startsWith('digest:morning:'));
    const evenings = out.filter((r) => r.id.startsWith('digest:evening:'));
    expect(evenings[0]!.id).toBe('digest:evening:2026-11-29');
    expect(new Date(evenings[0]!.fireAt).toISOString()).toBe('2026-11-29T14:30:00.000Z'); // 21:30 local
    expect(mornings[0]!.id).toBe('digest:morning:2026-11-30'); // today's 07:00 already passed
    expect(mornings.length + evenings.length).toBe(10);
    expect(mornings[0]!.body).toContain('chưa có gì xếp lịch');
    expect(mornings[0]!.data.url).toBe('nhip://brief');
  });

  it("morning text counts that day's accepted blocks and open deadlines", () => {
    const out = desiredDigests({
      now: NOW,
      tz: TZ,
      settings,
      blocks: [
        { start: at('2026-11-30T12:00:00Z'), status: 'accepted' },
        { start: at('2026-11-30T13:00:00Z'), status: 'synced' },
        { start: at('2026-11-30T14:00:00Z'), status: 'proposed' }, // not accepted
        { start: at('2026-11-30T15:00:00Z'), status: 'accepted', taskDone: true },
      ],
      tasks: [
        { id: 't1', title: 'Báo cáo', deadline_at: '2026-11-30T16:59:00Z', status: 'todo' },
        { id: 't2', title: 'Xong rồi', deadline_at: '2026-11-30T16:00:00Z', status: 'done' },
      ],
    });
    expect(out.find((r) => r.id === 'digest:morning:2026-11-30')!.body).toBe('2 khối việc · 1 hạn chót hôm nay. Chạm để xem.');
  });

  it('deadline reminders: per offset, future only, quiet hours respected, capped', () => {
    const tasks = [
      // due Mon 23:30 local → 1-day reminder Sun 23:30 is in quiet hours → moved to 06:30 Mon
      { id: 'a', title: 'Nộp lab', deadline_at: '2026-11-30T16:30:00Z', status: 'todo' },
      ...Array.from({ length: 12 }, (_, i) => ({
        id: `x${i}`,
        title: `Việc ${i}`,
        deadline_at: new Date(NOW + (2 + i) * 86_400_000).toISOString(),
        status: 'todo',
      })),
    ];
    const out = desiredDigests({ now: NOW, tz: TZ, tasks, blocks: [], settings });
    const dl = out.filter((r) => r.id.startsWith('deadline:'));
    expect(dl).toHaveLength(DEADLINE_MAX);
    const a = dl.find((r) => r.id.startsWith('deadline:a:1440:'))!;
    expect(new Date(a.fireAt).toISOString()).toBe('2026-11-29T23:30:00.000Z'); // 06:30 local
    expect(a.title).toBe('Hạn chót: Nộp lab');
    expect(a.body).toBe('Còn 1 ngày. Chạm để xem việc.');
    expect(dl.some((r) => r.id.startsWith('deadline:a:10080:'))).toBe(false); // 7 days before is in the past
  });

  it('respects turned-off brief/review and fits under the iOS limit with block reminders', () => {
    const out = desiredDigests({
      now: NOW,
      tz: TZ,
      tasks: [],
      blocks: [],
      settings: { ...settings, morningEnabled: false, eveningEnabled: false },
    });
    expect(out).toEqual([]);
    expect(IOS_PENDING_LIMIT - DIGEST_BUDGET).toBe(45);
  });

  it('reminds to re-install the free build one day before it expires (not in quiet hours)', () => {
    const expiresAt = Date.parse('2026-12-03T17:00:00Z'); // Fri 00:00 local → reminder Thu 00:00 is quiet → 06:30
    const out = desiredDigests({ now: NOW, tz: TZ, tasks: [], blocks: [], settings, expiresAt });
    const r = out.find((x) => x.id.startsWith('digest:expiry:'))!;
    expect(new Date(r.fireAt).toISOString()).toBe('2026-12-02T23:30:00.000Z');
    expect(r.title).toContain('cài lại');
    expect(
      desiredDigests({ now: NOW, tz: TZ, tasks: [], blocks: [], settings, expiresAt: NOW + 3_600_000 }).some((x) =>
        x.id.startsWith('digest:expiry:'),
      ),
    ).toBe(false);
  });
});
