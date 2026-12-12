/**
 * Block detail: open task · Đổi giờ (valid slots, any day from the month calendar, or an exact
 * start on the dial — an accessible alternative to dragging; every move is validated) · done · drop.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { DatePickerSheet } from '../../components/DatePickerSheet';
import { errorMessage } from '../../components/QueryState';
import { Sheet } from '../../components/Sheet';
import { showToast } from '../../components/Toast';
import { TimeField } from '../../components/TimeField';
import { useSync } from '../../hooks/useSync';
import { vi } from '../../i18n/vi';
import { dropBlock } from '../../lib/api/blocks';
import { completionPatch, useUpdateTask } from '../../lib/api/mutations';
import type { Task, TaskBlock } from '../../lib/api/types';
import { slotOptions } from '../../lib/planning/moves';
import { formatDayHeader, formatDurationLong, formatTimeRange } from '../../lib/time/format';
import { addDaysToKey, dateKeyOf, hhmmOf, localToInstant, MINUTE } from '../../lib/time/tz';
import { spacing } from '../../theme/tokens';
import { planTaskOf, type usePlanningData } from './usePlanningData';
import { onTaskToggled } from '../mascot/events';
import { usePomodoroStore } from '../pomodoro/store';
import { usePrefsStore } from '../../stores/prefs';

export function BlockSheet({
  block,
  task,
  planning,
  onClose,
  onMove,
}: {
  block: TaskBlock;
  task: Task;
  planning: ReturnType<typeof usePlanningData>;
  onClose: () => void;
  onMove: (start: number) => Promise<void>;
}) {
  const tz = planning.rules.tz;
  const start = Date.parse(block.start_at);
  const end = Date.parse(block.end_at);
  const [picking, setPicking] = useState(false);
  const [day, setDay] = useState(dateKeyOf(start, tz));
  const update = useUpdateTask();
  const { connected, syncNow } = useSync();
  const withPomodoro = usePrefsStore((s) => s.pomodoro.withSchedule);
  const [pickingDay, setPickingDay] = useState(false);
  const today = dateKeyOf(planning.now, tz);
  const nearby = [-1, 0, 1, 2].map((off) => addDaysToKey(dateKeyOf(start, tz), off)).filter((k) => k >= today);
  const dayChips = nearby.includes(day) ? nearby : [...nearby, day];

  const options = useMemo(() => {
    if (!picking) return [];
    const window = { start: localToInstant(day, 0, tz), end: localToInstant(day, 1440, tz) };
    return slotOptions(planning.moveContext(new Set([block.id])), planTaskOf(task), Math.round((end - start) / MINUTE), window);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking, day, planning.ctx]);

  const drop = async () => {
    try {
      await dropBlock(block.id);
      await planning.refetch();
      if (connected) void syncNow({ force: true });
      showToast(vi.block.dropped);
      onClose();
    } catch (e) {
      showToast(errorMessage(e), { tone: 'error' });
    }
  };

  return (
    <Sheet visible onClose={onClose} label={task.title}>
      <AppText variant="section">{task.title}</AppText>
      <AppText variant="secondary" numeric>
        {`${formatDayHeader(dateKeyOf(start, tz))} · ${formatTimeRange(start, end, tz)} · ${formatDurationLong(Math.round((end - start) / MINUTE))}`}
      </AppText>
      {block.status === 'conflict' && (
        <AppText variant="secondary" tone="danger">
          {vi.block.conflict}
        </AppText>
      )}
      {picking && (
        <View style={styles.picker}>
          <View style={styles.wrap}>
            {dayChips.map((k) => (
              <Chip key={k} label={formatDayHeader(k)} selected={day === k} onPress={() => setDay(k)} />
            ))}
            <Chip icon="calendar-outline" label={vi.block.otherDay} onPress={() => setPickingDay(true)} />
          </View>
          {options.length === 0 ? (
            <AppText variant="secondary" tone="warning">
              {vi.review.noValidSlots}
            </AppText>
          ) : (
            <View style={styles.wrap}>
              {options.map((o) => (
                <Chip
                  key={o.start}
                  label={formatTimeRange(o.start, o.end, tz)}
                  selected={o.start === start}
                  onPress={() => void onMove(o.start)}
                />
              ))}
            </View>
          )}
          <View style={styles.exactRow}>
            <AppText variant="secondary" tone="muted">
              {vi.block.exactTime}
            </AppText>
            <TimeField
              label={vi.block.exactTime}
              value={day === dateKeyOf(start, tz) ? hhmmOf(start, tz) : null}
              onChange={(hhmm) => void onMove(localToInstant(day, hhmm, tz))}
              compact
            />
          </View>
          <DatePickerSheet
            visible={pickingDay}
            value={day}
            today={today}
            minDate={today}
            onClose={() => setPickingDay(false)}
            onPick={(key) => {
              setDay(key);
              setPickingDay(false);
            }}
          />
        </View>
      )}
      <View style={styles.actions}>
        <Button
          label={vi.block.openTask}
          variant="secondary"
          onPress={() => {
            onClose();
            router.push({ pathname: '/task/[id]', params: { id: task.id } });
          }}
        />
        {withPomodoro && task.status !== 'done' && (
          <Button
            label={vi.pomodoro.startFor}
            icon="timer-outline"
            variant="secondary"
            onPress={() => {
              update.mutate({ id: task.id, patch: { status: 'doing', completed_at: null } });
              usePomodoroStore.getState().startSession(task.id);
              onClose();
              router.push('/focus');
            }}
          />
        )}
        <Button label={vi.block.changeTime} variant={picking ? 'primary' : 'secondary'} onPress={() => setPicking((p) => !p)} />
        {task.status !== 'done' && (
          <Button
            label={vi.block.markDone}
            variant="secondary"
            onPress={() => {
              update.mutate({ id: task.id, patch: completionPatch(true) });
              onTaskToggled(true);
              onClose();
            }}
          />
        )}
        <Button label={vi.block.drop} variant="ghost" onPress={() => void drop()} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  picker: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  exactRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  actions: { gap: spacing.sm },
});
