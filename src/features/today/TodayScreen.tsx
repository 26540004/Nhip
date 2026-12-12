/**
 * Today — calm, one focal point: "What do I do now?"
 *  - Bây giờ: the one task to look at (started / running now / starting soon / best to do).
 *  - Làm ngay: small tasks (≤ 15 phút) to clear between things.
 *  - Tiếp theo: what is left on today's calendar (the full day lives on the Lịch tab).
 *  - Chưa xếp lịch: one row with a count and "✦ Xếp bằng AI" (no floating button: the
 *    bottom-right corner belongs to the hosting badge on the web).
 * Whether today is realistic sits in one line under the title ("Còn trống 3 giờ").
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Checkbox } from '../../components/Checkbox';
import { QueryState } from '../../components/QueryState';
import { Screen } from '../../components/Screen';
import { TaskRow } from '../../components/TaskRow';
import { showToast } from '../../components/Toast';
import { useNow } from '../../hooks/useNow';
import { useSync } from '../../hooks/useSync';
import { vi } from '../../i18n/vi';
import { completionPatch, usePendingSyncCount, useUpdateTask } from '../../lib/api/mutations';
import { useBlocks, useBusy, useCollections, useSettings, useTasks } from '../../lib/api/queries';
import { isDemo } from '../../lib/api/supabase';
import type { Task } from '../../lib/api/types';
import { playMeow } from '../../lib/sound';
import { computeLoads } from '../../lib/planning/capacity';
import { rulesFromSettings } from '../../lib/settings/rules';
import { unscheduledForToday } from '../../lib/tasks/grouping';
import { formatDurationCompact, formatDurationLong, formatTimeRange } from '../../lib/time/format';
import { classOccurrences, type SlotContext } from '../../lib/time/slots';
import { dateKeyOf, hhmmOf, localToInstant, parseDateKey, weekdayOfKey } from '../../lib/time/tz';
import {
  type DayBlock,
  dayRoom,
  type FocusItem,
  type NextItem,
  pickFocus,
  quickTasks,
  SNOOZE_MINUTES,
  upcoming,
} from '../../lib/today/focus';
import { mascotName, usePrefsStore } from '../../stores/prefs';
import { usePomodoroStore } from '../pomodoro/store';
import { useUiStore } from '../../stores/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, touchTarget } from '../../theme/tokens';
import { HabitsPromptCard, MorningBriefCard, NotificationPromptCard } from '../brief/TodayCards';
import { consumeGreeting, onTaskToggled, useMascotEvents } from '../mascot/events';
import { type CatPose, PixelCat } from '../mascot/PixelCat';
import { AiPlanSheet } from '../plan/AiPlanButton';
import { useStartPlan } from '../plan/useStartPlan';

const MIN = 60_000;

function longDate(key: string): string {
  const { m, d } = parseDateKey(key);
  return vi.today.dateLong(vi.weekdays[weekdayOfKey(key)], d, m);
}

export function TodayScreen() {
  const { colors } = useTheme();
  const now = useNow(30_000);
  const demoDismissed = useUiStore((s) => s.demoBannerDismissed);
  const dismissDemo = useUiStore((s) => s.dismissDemoBanner);
  const snoozed = useUiStore((s) => s.snoozed);
  const settings = useSettings();
  const rules = useMemo(() => rulesFromSettings(settings.data), [settings.data]);
  const today = dateKeyOf(now, rules.tz);
  const dayStart = localToInstant(today, 0, rules.tz);
  const dayEnd = localToInstant(today, 1440, rules.tz);
  const fromIso = new Date(dayStart).toISOString();
  const toIso = new Date(dayEnd).toISOString();

  const tasksQ = useTasks();
  const blocksQ = useBlocks(fromIso, toIso);
  const busyQ = useBusy(fromIso, toIso);
  const collections = useCollections().data ?? [];
  const update = useUpdateTask();
  const pending = usePendingSyncCount();
  const sync = useSync();
  const plan = useStartPlan();
  const [aiOpen, setAiOpen] = useState(false);
  const [showUnscheduled, setShowUnscheduled] = useState(false);
  // 320 px phones: "✦ AI" instead of "✦ Xếp bằng AI" so the row stays on one line.
  const narrow = useWindowDimensions().width < 360;

  const tasks = useMemo(() => tasksQ.data ?? [], [tasksQ.data]);
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const ctx: SlotContext = {
    tz: rules.tz,
    range: { start: dayStart, end: dayEnd },
    workHours: rules.workHours,
    studyWindows: rules.studyWindows,
    classSessions: rules.classSessions,
    exceptions: rules.exceptions,
    busy: [],
  };

  const blocks = blocksQ.data ?? [];
  const dayBlocks: DayBlock[] = [];
  const nextItems: NextItem[] = [];
  for (const b of blocks) {
    const task = taskById.get(b.task_id);
    if (!task) continue;
    const start = Date.parse(b.start_at);
    const end = Date.parse(b.end_at);
    dayBlocks.push({ id: b.id, taskId: task.id, start, end });
    if (task.status !== 'done' && task.status !== 'dropped')
      nextItems.push({ id: b.id, kind: 'block', title: task.title, start, end, space: task.space, taskId: task.id });
  }
  classOccurrences(ctx).forEach((o, i) => {
    const session = settings.data?.classSessions.find((c) => c.id === o.classSessionId);
    const name = collections.find((c) => c.id === session?.collection_id)?.name ?? vi.today.classTag;
    nextItems.push({ id: `class-${i}`, kind: 'class', title: name, start: o.start, end: o.end, space: 'study', taskId: null });
  });
  for (const e of busyQ.data ?? []) {
    if (e.all_day) continue;
    nextItems.push({
      id: e.id,
      kind: 'external',
      title: e.title ?? vi.today.googleEvent,
      start: Date.parse(e.start_at),
      end: Date.parse(e.end_at),
      space: null,
      taskId: null,
    });
  }

  const loads = computeLoads(
    dayBlocks.flatMap((b) => {
      const t = taskById.get(b.taskId);
      return t ? [{ space: t.space, start: b.start, end: b.end }] : [];
    }),
    rules.capacity,
    [today],
    rules.tz,
  ).filter((l) => l.date === today);
  const room = dayRoom(loads);

  const scheduledIds = new Set(blocks.map((b) => b.task_id));
  const unscheduled = unscheduledForToday(tasks, scheduledIds, now, rules.tz);
  const focus = pickFocus({ now, tasks, blocks: dayBlocks, unscheduled, snoozed });
  const laterToday = new Set(dayBlocks.filter((b) => b.end > now).map((b) => b.taskId));
  const quick = quickTasks(tasks, { now, exclude: new Set([...(focus ? [focus.task.id] : []), ...laterToday]) });
  const next = upcoming(nextItems, { now, excludeIds: new Set(focus?.block ? [focus.block.id] : []) });

  const complete = (t: Task, done: boolean) => {
    update.mutate({ id: t.id, patch: completionPatch(done) });
    onTaskToggled(done);
  };

  return (
    <Screen
      title={vi.today.title}
      eyebrow={longDate(today)}
      subtitle={
        <StatusLine
          room={room}
          hasCapacity={loads.some((l) => l.maxMinutes > 0)}
          sync={sync.connected ? sync.state : null}
          pending={pending}
          onRebalance={() => void plan.start({ rebalance_date: today })}
        />
      }
      narrow
      onRefresh={() => {
        void sync.syncNow({ force: true });
        void Promise.all([tasksQ.refetch(), blocksQ.refetch(), busyQ.refetch()]);
      }}
      refreshing={tasksQ.isRefetching}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={vi.tabs.settings}
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [
            styles.avatar,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <Ionicons name="person-outline" size={21} color={colors.textBody} />
        </Pressable>
      }
    >
      {isDemo && !demoDismissed && (
        <Card ai>
          <AppText variant="meta" tone="primary">
            {vi.demo.tag}
          </AppText>
          <AppText variant="secondary">{vi.demo.banner}</AppText>
          <Button label={vi.demo.gotIt} variant="secondary" onPress={dismissDemo} />
        </Card>
      )}

      <QueryState isLoading={tasksQ.isLoading} error={tasksQ.error} hasData={tasksQ.data != null} onRetry={() => void tasksQ.refetch()}>
        <FocusCard
          focus={focus}
          now={now}
          tz={rules.tz}
          onStart={(t) => {
            update.mutate({ id: t.id, patch: { status: 'doing', completed_at: null } });
            // "Dùng Pomodoro với lịch": the task opens a focus session on the Pomodoro tab.
            if (usePrefsStore.getState().pomodoro.withSchedule) {
              usePomodoroStore.getState().startSession(t.id);
              router.push('/focus');
            } else showToast(vi.today.focus.started);
          }}
          onDone={(t) => complete(t, true)}
        />

        {quick.items.length > 0 && (
          <View style={styles.section} accessibilityLabel={vi.today.quick.title}>
            <View style={styles.sectionHead}>
              <AppText variant="body" weight="semibold" tone="heading" accessibilityRole="header">
                {vi.today.quick.title}
              </AppText>
              <AppText variant="secondary" tone="muted">
                {vi.today.quick.summary(quick.items.length, formatDurationLong(quick.minutes))}
              </AppText>
            </View>
            {quick.items.map((t, i) => (
              <View
                key={t.id}
                style={[styles.listRow, i < quick.items.length - 1 && { borderBottomColor: colors.divider, borderBottomWidth: 1 }]}
              >
                <Checkbox checked={false} onChange={(v) => complete(t, v)} label={vi.today.quick.markDone(t.title)} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={vi.today.focus.open(t.title)}
                  onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                  style={styles.rowBody}
                >
                  <AppText variant="body" weight="medium" tone="heading" numberOfLines={2} style={styles.flex}>
                    {t.title}
                  </AppText>
                  <AppText variant="secondary" tone="muted" numeric>
                    {formatDurationCompact(t.estimate_minutes ?? 0)}
                  </AppText>
                </Pressable>
              </View>
            ))}
            {quick.count > quick.items.length && (
              <Pressable accessibilityRole="link" onPress={() => router.push('/tasks')} style={styles.moreLink}>
                <AppText variant="secondary" tone="primary" weight="semibold">
                  {vi.today.quick.more(quick.count - quick.items.length)}
                </AppText>
              </Pressable>
            )}
          </View>
        )}

        <View style={styles.section} accessibilityLabel={vi.today.next.title}>
          <View style={styles.sectionHead}>
            <AppText variant="body" weight="semibold" tone="heading" accessibilityRole="header">
              {vi.today.next.title}
            </AppText>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={vi.today.next.allLabel}
              onPress={() => router.push('/calendar')}
              hitSlop={10}
              style={styles.inline}
            >
              <AppText variant="secondary" tone="primary" weight="semibold">
                {vi.today.next.all}
              </AppText>
              <Ionicons name="chevron-forward" size={14} color={colors.primaryText} />
            </Pressable>
          </View>
          {next.length === 0 ? (
            <AppText variant="secondary" tone="muted" style={styles.emptyLine}>
              {vi.today.next.empty}
            </AppText>
          ) : (
            next.map((it, i) => {
              const running = it.start <= now;
              const dot = it.space === 'study' ? colors.study : it.space === 'work' ? colors.work : colors.external;
              return (
                <Pressable
                  key={it.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${running ? vi.today.next.now : hhmmOf(it.start, rules.tz)}, ${it.title}${
                    it.space ? `, ${vi.space[it.space]}` : ''
                  }`}
                  onPress={() =>
                    it.taskId ? router.push({ pathname: '/task/[id]', params: { id: it.taskId } }) : router.push('/calendar')
                  }
                  style={({ pressed }) => [
                    styles.nextRow,
                    i < next.length - 1 && { borderBottomColor: colors.divider, borderBottomWidth: 1 },
                    { opacity: pressed ? 0.7 : 1 },
                  ]}
                >
                  <AppText variant="secondary" tone={running ? 'primary' : 'muted'} numeric style={styles.time}>
                    {hhmmOf(it.start, rules.tz)}
                  </AppText>
                  <AppText variant="body" weight="medium" tone="heading" numberOfLines={1} style={styles.flex}>
                    {it.title}
                  </AppText>
                  <View style={[styles.dot, { backgroundColor: dot }]} />
                </Pressable>
              );
            })
          )}
        </View>

        <View>
          <View style={[styles.unscheduled, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showUnscheduled }}
              accessibilityLabel={vi.today.unscheduledRow.label(unscheduled.length)}
              onPress={() => setShowUnscheduled((v) => !v)}
              style={styles.unscheduledLeft}
            >
              <AppText variant="body" weight="medium" tone="heading" numberOfLines={1}>
                {vi.today.unscheduled}
              </AppText>
              {unscheduled.length > 0 && (
                <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
                  <AppText variant="meta" weight="semibold" numeric style={{ color: colors.onPrimarySoft }}>
                    {unscheduled.length}
                  </AppText>
                </View>
              )}
              {unscheduled.length > 0 && (
                <Ionicons name={showUnscheduled ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={vi.today.unscheduledRow.aiLabel}
              onPress={() => setAiOpen(true)}
              hitSlop={6}
              style={({ pressed }) => [styles.aiLink, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Ionicons name="sparkles" size={15} color={colors.primaryText} />
              <AppText variant="secondary" tone="primary" weight="semibold">
                {narrow ? vi.today.unscheduledRow.aiShort : vi.today.unscheduledRow.ai}
              </AppText>
            </Pressable>
          </View>
          {showUnscheduled &&
            unscheduled.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                collection={collections.find((c) => c.id === t.collection_id)}
                now={now}
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                onToggle={(done) => complete(t, done)}
              />
            ))}
        </View>

        <NotificationPromptCard />
        <HabitsPromptCard />
        <MorningBriefCard />
      </QueryState>
      <AiPlanSheet visible={aiOpen} onClose={() => setAiOpen(false)} />
    </Screen>
  );
}

/** "Còn trống 3 giờ · đã đồng bộ" — or the overload with a way out. */
function StatusLine({
  room,
  hasCapacity,
  sync,
  pending,
  onRebalance,
}: {
  room: { free: number; over: number };
  hasCapacity: boolean;
  sync: 'idle' | 'syncing' | 'error' | null;
  pending: number;
  onRebalance: () => void;
}) {
  const parts: React.ReactNode[] = [];
  if (room.over > 0) {
    parts.push(
      <AppText key="over" variant="secondary" tone="warning" weight="semibold">
        {vi.today.over(formatDurationLong(room.over))}
      </AppText>,
      <AppText key="rebalance" variant="secondary" tone="primary" weight="semibold" accessibilityRole="button" onPress={onRebalance}>
        {vi.today.rebalance}
      </AppText>,
    );
  } else if (hasCapacity) {
    parts.push(
      <AppText key="free" variant="secondary" tone="muted">
        {room.free > 0 ? vi.today.freeLeft(formatDurationLong(room.free)) : vi.today.full}
      </AppText>,
    );
  }
  if (sync) {
    parts.push(
      sync === 'error' ? (
        <AppText key="sync" variant="secondary" tone="danger" accessibilityRole="button" onPress={() => router.push('/settings/google')}>
          {vi.today.syncErrorShort}
        </AppText>
      ) : (
        <AppText key="sync" variant="secondary" tone="muted">
          {sync === 'syncing' ? vi.today.syncingShort : vi.today.syncedShort}
        </AppText>
      ),
    );
  }
  if (pending > 0)
    parts.push(
      <AppText key="pending" variant="secondary" tone="warning">
        {vi.today.pendingShort(pending)}
      </AppText>,
    );
  if (parts.length === 0) return null;
  return (
    <View style={styles.status}>
      {parts.map((p, i) => (
        <View key={i} style={styles.inline}>
          {i > 0 && (
            <AppText variant="secondary" tone="muted">
              ·
            </AppText>
          )}
          {p}
        </View>
      ))}
    </View>
  );
}

function FocusCard({
  focus,
  now,
  tz,
  onStart,
  onDone,
}: {
  focus: FocusItem | null;
  now: number;
  tz: string;
  onStart: (t: Task) => void;
  onDone: (t: Task) => void;
}) {
  const { colors, effects, radius, name: themeName } = useTheme();
  const snooze = useUiStore((s) => s.snooze);
  const unsnooze = useUiStore((s) => s.unsnooze);
  const setQuickAdd = useUiStore((s) => s.setQuickAddOpen);
  const mascotOn = usePrefsStore((s) => s.mascot.enabled);
  const names = usePrefsStore((s) => s.mascot.names);
  const greeting = useMascotEvents((s) => s.greeting);
  const [awake, setAwake] = useState(false);
  const [petted, setPetted] = useState(false);
  const catName = mascotName(names, themeName);
  // "Lâu chưa mở": asleep at first, wakes up happy and says hello.
  const pose: CatPose = petted ? 'happy' : greeting ? (awake ? 'happy' : 'sleep') : 'sit';

  useEffect(() => {
    if (!greeting || !mascotOn) return;
    const t1 = setTimeout(() => {
      setAwake(true);
      showToast(vi.today.greet(catName));
    }, 2200);
    const t2 = setTimeout(() => {
      setAwake(false);
      consumeGreeting();
    }, 4400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [greeting, mascotOn, catName]);

  const pet = () => {
    playMeow();
    setPetted(true);
    setTimeout(() => setPetted(false), 1600);
  };
  const cat = mascotOn ? (
    <View style={styles.cat}>
      <PixelCat pose={pose} px={4} label={vi.appearance.catLabel(catName)} onPress={pet} />
    </View>
  ) : null;

  const card = [
    styles.hero,
    { backgroundColor: colors.surface, borderColor: colors.heroBorder, borderRadius: radius.hero },
    effects.hero,
    mascotOn && styles.heroWithCat,
  ];

  if (!focus) {
    return (
      <View style={card} accessibilityLabel={vi.today.focus.label}>
        <AppText variant="body" weight="semibold" tone="heading" style={styles.heroTitlePad}>
          {vi.today.focus.emptyTitle}
        </AppText>
        <AppText variant="secondary" tone="muted" style={styles.heroTitlePad}>
          {vi.today.focus.emptyBody}
        </AppText>
        <View style={styles.heroActions}>
          <Button label={vi.today.focus.add} icon="add" onPress={() => setQuickAdd(true)} large style={styles.flex} />
        </View>
        {cat}
      </View>
    );
  }

  const { task, block, kind } = focus;
  const label = vi.today.focus[kind];
  const when = block
    ? kind === 'soon'
      ? `${formatTimeRange(block.start, block.end, tz)} · ${vi.today.focus.inMinutes(Math.max(1, Math.round((block.start - now) / MIN)))}`
      : formatTimeRange(block.start, block.end, tz)
    : null;
  const minutes = block ? Math.round((block.end - block.start) / MIN) : task.estimate_minutes;
  const meta = [vi.today.spaceShort[task.space], minutes ? formatDurationLong(minutes) : null].filter(Boolean).join(' · ');
  const doing = task.status === 'doing';

  return (
    <View style={card} accessibilityLabel={vi.today.focus.label}>
      <View style={styles.heroLabelRow}>
        <AppText variant="meta" weight="bold" style={[styles.kicker, { color: colors.primaryText }]}>
          {label}
        </AppText>
        {when && (
          <AppText variant="secondary" tone="muted" numeric>
            {when}
          </AppText>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={vi.today.focus.open(task.title)}
        onPress={() => router.push({ pathname: '/task/[id]', params: { id: task.id } })}
      >
        <AppText weight="semibold" tone="heading" numberOfLines={3} style={[styles.heroTitle, styles.heroTitlePad]}>
          {task.title}
        </AppText>
      </Pressable>
      <View style={styles.inline}>
        <View style={[styles.dot, { backgroundColor: task.space === 'study' ? colors.study : colors.work }]} />
        <AppText variant="secondary" tone="muted">
          {meta}
        </AppText>
      </View>
      <View style={styles.heroActions}>
        {doing ? (
          <Button label={vi.today.focus.done} icon="checkmark" onPress={() => onDone(task)} large style={styles.mainAction} />
        ) : (
          <Button label={vi.today.focus.start} icon="play" onPress={() => onStart(task)} large style={styles.mainAction} />
        )}
        <Button
          label={vi.today.focus.later}
          variant="secondary"
          large
          style={styles.laterAction}
          onPress={() => {
            snooze(task.id, Date.now() + SNOOZE_MINUTES * MIN);
            showToast(vi.today.focus.laterDone, { action: { label: vi.today.focus.undo, onPress: () => unsnooze(task.id) } });
          }}
        />
      </View>
      {cat}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 2, marginTop: 2 },
  avatar: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { borderWidth: 1, padding: 18, gap: 6 },
  heroWithCat: { marginTop: 50 },
  heroLabelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  kicker: { letterSpacing: 0.7 },
  heroTitle: { fontSize: 21, lineHeight: 27 },
  heroTitlePad: { paddingRight: 64 },
  heroActions: { flexDirection: 'row', gap: spacing.sm, marginTop: 10 },
  mainAction: { flex: 1, paddingHorizontal: spacing.md },
  laterAction: { paddingHorizontal: 18 },
  cat: { position: 'absolute', right: 16, top: -50 },
  section: { gap: 0 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 4, gap: spacing.md },
  listRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginLeft: -10 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  moreLink: { minHeight: touchTarget, justifyContent: 'center' },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  time: { width: 46 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  emptyLine: { paddingVertical: spacing.sm },
  unscheduled: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 10,
    gap: spacing.sm,
  },
  unscheduledLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: touchTarget },
  badge: { minWidth: 24, height: 24, paddingHorizontal: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  aiLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: touchTarget, paddingHorizontal: 4 },
});
