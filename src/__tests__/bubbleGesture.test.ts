import { createGesture, DOUBLE_TAP_MS, HOLD_MS, type Timers } from '../features/bubble/gesture';
import type { BubbleGesture } from '../stores/prefs';

function fakeTimers() {
  let now = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  let next = 1;
  const timers: Timers = {
    set: (fn, ms) => {
      const id = next++;
      pending.set(id, { at: now + ms, fn });
      return id;
    },
    clear: (id) => void pending.delete(id as number),
  };
  const advance = (ms: number) => {
    now += ms;
    for (const [id, p] of [...pending]) {
      if (p.at > now) continue;
      pending.delete(id);
      p.fn();
    }
  };
  return { timers, advance, now: () => now };
}

function setup(mode: BubbleGesture) {
  const t = fakeTimers();
  let fired = 0;
  const g = createGesture(
    () => mode,
    () => fired++,
    t.timers,
  );
  const tap = (x = 10, y = 10, hold = 80) => {
    g.down({ x, y, t: t.now() });
    t.advance(hold);
    g.up({ x, y, t: t.now() });
  };
  return { g, t, tap, fired: () => fired };
}

describe('bubble gesture', () => {
  it('double: two quick taps open, one does not', () => {
    const s = setup('double');
    s.tap();
    expect(s.fired()).toBe(0);
    s.t.advance(120);
    s.tap();
    expect(s.fired()).toBe(1);
  });

  it('double: taps too far apart in time or space do not count', () => {
    const s = setup('double');
    s.tap();
    s.t.advance(DOUBLE_TAP_MS + 50);
    s.tap();
    expect(s.fired()).toBe(0);
    s.t.advance(100);
    s.tap(200, 10);
    expect(s.fired()).toBe(0);
    // A third tap right after the second one completes a fresh pair.
    s.t.advance(100);
    s.tap(200, 12);
    expect(s.fired()).toBe(1);
  });

  it('a drag or a long press is not a tap', () => {
    const s = setup('double');
    s.tap();
    s.g.down({ x: 10, y: 10, t: s.t.now() });
    s.g.move({ x: 40, y: 10, t: s.t.now() + 30 });
    s.g.up({ x: 40, y: 10, t: s.t.now() + 60 });
    expect(s.fired()).toBe(0);
    const slow = setup('single');
    slow.tap(10, 10, 600);
    expect(slow.fired()).toBe(0);
  });

  it('hold: opens after the delay without waiting for release, once', () => {
    const s = setup('hold');
    s.g.down({ x: 5, y: 5, t: s.t.now() });
    s.t.advance(HOLD_MS - 10);
    expect(s.fired()).toBe(0);
    s.t.advance(20);
    expect(s.fired()).toBe(1);
    s.g.up({ x: 5, y: 5, t: s.t.now() });
    expect(s.fired()).toBe(1);
    // Moving away cancels the hold; quick taps do nothing in this mode.
    s.g.down({ x: 5, y: 5, t: s.t.now() });
    s.g.move({ x: 40, y: 5, t: s.t.now() });
    s.t.advance(HOLD_MS + 10);
    s.tap();
    s.tap();
    expect(s.fired()).toBe(1);
  });

  it('single: one tap opens; the mode is read on every gesture', () => {
    let mode: BubbleGesture = 'single';
    const t = fakeTimers();
    let fired = 0;
    const g = createGesture(
      () => mode,
      () => fired++,
      t.timers,
    );
    g.down({ x: 0, y: 0, t: 0 });
    g.up({ x: 0, y: 0, t: 50 });
    expect(fired).toBe(1);
    mode = 'double';
    g.down({ x: 0, y: 0, t: 1000 });
    g.up({ x: 0, y: 0, t: 1050 });
    expect(fired).toBe(1);
  });
});
