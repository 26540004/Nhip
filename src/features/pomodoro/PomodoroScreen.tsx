/**
 * Pomodoro tab: always in the menu, usable on its own. With "Dùng Pomodoro với lịch" on,
 * "Bắt đầu" on Today / a calendar block opens a session here for that task.
 * One focal point: the ring and its clock. Sound, quiet mode and the floating window sit below.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, useWindowDimensions, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Chip } from '../../components/Chip';
import { HeaderIconButton } from '../../components/HeaderIconButton';
import { ProgressRing } from '../../components/ProgressRing';
import { Screen } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import { showToast } from '../../components/Toast';
import { useNow } from '../../hooks/useNow';
import { vi } from '../../i18n/vi';
import { useTasks } from '../../lib/api/queries';
import { bySuggestion } from '../../lib/today/focus';
import { usePrefsStore } from '../../stores/prefs';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, touchTarget } from '../../theme/tokens';
import { PixelCat } from '../mascot/PixelCat';
import { primeAudio } from '../../lib/sound';
import { floatingSupported, openFloating } from './floating';
import { formatClock, progress, remainingMs } from './logic';
import { ambientSupported } from './sound';
import { SOUND_ORDER, usePomodoroStore } from './store';

const p = vi.pomodoro;

export function PomodoroScreen() {
  const { colors, effects } = useTheme();
  const { width } = useWindowDimensions();
  const st = usePomodoroStore();
  const settings = usePrefsStore((s) => s.pomodoro);
  const mascot = usePrefsStore((s) => s.mascot);
  const tasks = useTasks().data;
  const now = useNow(st.timer.running ? 500 : 60_000);
  // Time the task picker was opened: its suggestion order is computed for that moment.
  const [pickAt, setPickAt] = useState<number | null>(null);
  const picking = pickAt != null;
  const setPicking = (open: boolean) => setPickAt(open ? Date.now() : null);
  const { timer } = st;
  const left = remainingMs(timer, now);
  const task = st.taskId ? tasks?.find((t) => t.id === st.taskId) : undefined;
  const size = Math.min(250, width - 96);
  const focusing = timer.running && timer.phase === 'focus';
  const phaseMin = timer.phase === 'focus' ? settings.focusMin : timer.phase === 'short' ? settings.shortMin : settings.longMin;

  const openTasks = useMemo(
    () =>
      pickAt == null
        ? []
        : (tasks ?? [])
            .filter((t) => (t.status === 'todo' || t.status === 'doing') && t.parent_task_id == null)
            .sort(bySuggestion(pickAt))
            .slice(0, 12),
    [tasks, pickAt],
  );

  const floating = async () => {
    primeAudio();
    const ok = await openFloating(
      {
        title: `Nhịp · ${p.title}`,
        phase: (ph) => p.phase[ph],
        round: (n, total) => p.round(n, total),
        pause: p.pause,
        resume: p.resume,
        skip: p.skip,
      },
      () => {
        const id = usePomodoroStore.getState().taskId;
        return (id && tasks?.find((t) => t.id === id)?.title) || null;
      },
    ).catch(() => false);
    if (!ok) showToast(p.floatingFailed, { tone: 'error' });
  };

  return (
    <Screen
      title={p.title}
      narrow
      subtitle={p.round(timer.round, settings.rounds)}
      right={<HeaderIconButton icon="options-outline" label={p.settings} onPress={() => router.push('/settings/pomodoro')} />}
    >
      <View style={styles.ringWrap}>
        <ProgressRing
          size={size}
          thickness={14}
          fraction={progress(timer, settings, now)}
          track={colors.dial.track}
          fill={colors.dial.progress}
          inner={colors.dial.inner}
        >
          <AppText variant="clock" tone="heading" numeric style={styles.clock} accessibilityLabel={p.tabRunning(formatClock(left))}>
            {formatClock(left)}
          </AppText>
          <AppText variant="secondary" tone="muted">
            {p.phaseLen(p.phase[timer.phase], phaseMin)}
          </AppText>
        </ProgressRing>
        {mascot.enabled && mascot.onPomodoro && (
          <View style={styles.cat}>
            <PixelCat pose={focusing ? 'sleep' : 'sit'} px={3} />
          </View>
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={task ? p.taskLabel(task.title) : p.pickTask}
        onPress={() => setPicking(true)}
        style={({ pressed }) => [styles.taskLine, { opacity: pressed ? 0.7 : 1 }]}
      >
        {task ? (
          <AppText variant="body" weight="semibold" tone="heading" numberOfLines={2} style={styles.centerText}>
            {task.title}
          </AppText>
        ) : (
          <View style={styles.inline}>
            <AppText variant="secondary" tone="muted">
              {p.noTask}
            </AppText>
            <AppText variant="secondary" tone="primary" weight="semibold">
              {p.pickTask}
            </AppText>
          </View>
        )}
      </Pressable>

      <View style={styles.controls}>
        <Pressable accessibilityRole="button" accessibilityLabel={p.reset} onPress={st.resetPhase} hitSlop={6} style={styles.sideBtn}>
          <Ionicons name="refresh" size={24} color={colors.textMuted} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={timer.running ? p.pause : timer.remainingMs < phaseMin * 60_000 ? p.resume : p.start}
          onPress={() => {
            primeAudio();
            st.toggle();
          }}
          style={({ pressed }) => [styles.mainBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }, effects.primaryButton]}
        >
          <Ionicons name={timer.running ? 'pause' : 'play'} size={30} color={colors.onPrimary} style={!timer.running && styles.playNudge} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={p.skip} onPress={st.skip} hitSlop={6} style={styles.sideBtn}>
          <Ionicons name="play-skip-forward" size={24} color={colors.textMuted} />
        </Pressable>
      </View>

      <View style={[styles.list, { borderTopColor: colors.divider }]}>
        <View style={[styles.row, { borderBottomColor: colors.divider }]}>
          <AppText variant="body" weight="medium" tone="heading" style={styles.flex}>
            {p.sound}
          </AppText>
          {ambientSupported ? (
            <Chip
              label={p.sounds[st.sound]}
              icon="chevron-forward"
              selected={st.sound !== 'off'}
              accessibilityLabel={p.soundLabel(p.sounds[st.sound])}
              onPress={() => {
                primeAudio();
                st.setSound(SOUND_ORDER[(SOUND_ORDER.indexOf(st.sound) + 1) % SOUND_ORDER.length]!);
              }}
            />
          ) : (
            <AppText variant="meta" tone="muted" style={styles.note}>
              {p.soundWebOnly}
            </AppText>
          )}
        </View>
        {ambientSupported && st.sound !== 'off' && (
          <View style={[styles.row, { borderBottomColor: colors.divider }]}>
            <AppText variant="secondary" tone="muted" style={styles.flex}>
              {p.volume}
            </AppText>
            <View style={styles.inline}>
              {p.volumes.map((v) => (
                <Chip key={v.label} label={v.label} selected={Math.abs(st.volume - v.value) < 0.05} onPress={() => st.setVolume(v.value)} />
              ))}
            </View>
          </View>
        )}
        <View style={[styles.row, { borderBottomColor: colors.divider }]}>
          <View style={styles.flex}>
            <AppText variant="body" weight="medium" tone="heading">
              {p.quiet}
            </AppText>
            <AppText variant="meta" tone="muted">
              {p.quietHelp}
            </AppText>
          </View>
          <Switch
            accessibilityLabel={p.quiet}
            value={st.quiet}
            onValueChange={st.setQuiet}
            trackColor={{ true: colors.primary, false: colors.inputBorder }}
            thumbColor="#FFFFFF"
            {...({ activeThumbColor: '#FFFFFF' } as object)}
          />
        </View>
      </View>

      {floatingSupported && (
        <Pressable
          accessibilityRole="button"
          onPress={() => void floating()}
          style={({ pressed }) => [styles.floatLink, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Ionicons name="browsers-outline" size={18} color={colors.primaryText} />
          <AppText variant="body" tone="primary" weight="semibold">
            {p.floating}
          </AppText>
        </Pressable>
      )}

      <Sheet visible={picking} onClose={() => setPicking(false)} label={p.pickTitle}>
        <AppText variant="section">{p.pickTitle}</AppText>
        <ScrollView style={styles.pickList}>
          {openTasks.length === 0 && (
            <AppText variant="secondary" tone="muted">
              {p.noTasks}
            </AppText>
          )}
          {openTasks.map((t) => (
            <Pressable
              key={t.id}
              accessibilityRole="button"
              accessibilityState={{ selected: t.id === st.taskId }}
              onPress={() => {
                st.setTask(t.id);
                setPicking(false);
              }}
              style={({ pressed }) => [styles.pickRow, { borderBottomColor: colors.divider, opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={[styles.dot, { backgroundColor: t.space === 'study' ? colors.study : colors.work }]} />
              <AppText
                variant="body"
                weight={t.id === st.taskId ? 'semibold' : 'medium'}
                tone="heading"
                numberOfLines={2}
                style={styles.flex}
              >
                {t.title}
              </AppText>
              {t.id === st.taskId && <Ionicons name="checkmark" size={18} color={colors.primaryText} />}
            </Pressable>
          ))}
        </ScrollView>
        {st.taskId && (
          <Chip
            label={p.clearTask}
            onPress={() => {
              st.setTask(null);
              setPicking(false);
            }}
          />
        )}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  ringWrap: { alignSelf: 'center', marginTop: spacing.lg },
  clock: { fontSize: 56, lineHeight: 62 },
  cat: { position: 'absolute', right: -34, bottom: -6 },
  taskLine: { alignSelf: 'center', minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: spacing.md, maxWidth: 420 },
  centerText: { textAlign: 'center' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  sideBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  mainBtn: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  playNudge: { marginLeft: 4 },
  list: { borderTopWidth: 1, marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, borderBottomWidth: 1, paddingVertical: 6 },
  note: { maxWidth: 180, textAlign: 'right' },
  floatLink: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touchTarget },
  pickList: { maxHeight: 360 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, borderBottomWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
