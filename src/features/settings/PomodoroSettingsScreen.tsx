/**
 * Cài đặt › Pomodoro: use it with the schedule or on its own, one-tap time sets with a known
 * basis, lengths, auto-start of breaks, and "Đặt lại mặc định" (with undo).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { HeaderIconButton } from '../../components/HeaderIconButton';
import { Screen } from '../../components/Screen';
import { showToast } from '../../components/Toast';
import { vi } from '../../i18n/vi';
import { clampSetting, DEFAULT_POMODORO, LIMITS, matchPreset, POMODORO_PRESETS } from '../pomodoro/logic';
import { usePomodoroStore } from '../pomodoro/store';
import { usePrefsStore } from '../../stores/prefs';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, touchTarget } from '../../theme/tokens';

const t = vi.pomodoroSettings;
type Key = keyof typeof LIMITS;
const STEP: Record<Key, number> = { focusMin: 5, shortMin: 1, longMin: 5, rounds: 1 };

export function PomodoroSettingsScreen() {
  const { colors, radius } = useTheme();
  const prefs = usePrefsStore((s) => s.pomodoro);
  const setPomodoro = usePrefsStore((s) => s.setPomodoro);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  const switchColors = {
    trackColor: { true: colors.primary, false: colors.inputBorder },
    thumbColor: '#FFFFFF',
    ...({ activeThumbColor: '#FFFFFF' } as object),
  };
  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }];
  const preset = matchPreset(prefs);

  const resetAll = () => {
    const before = { prefs, sound: usePomodoroStore.getState() };
    setPomodoro({ ...DEFAULT_POMODORO, withSchedule: true });
    const s = usePomodoroStore.getState();
    s.setSound('off');
    s.setBell('soft');
    s.setVolume(0.5);
    s.setQuiet(true);
    showToast(t.resetDone, {
      action: {
        label: vi.common.undo,
        onPress: () => {
          setPomodoro(before.prefs);
          const now = usePomodoroStore.getState();
          now.setSound(before.sound.sound);
          now.setBell(before.sound.bell);
          now.setVolume(before.sound.volume);
          now.setQuiet(before.sound.quiet);
        },
      },
      durationMs: 6000,
    });
  };

  const stepper = (key: Key, label: string, format: (n: number) => string, last = false) => {
    const value = prefs[key];
    const change = (d: number) => setPomodoro({ [key]: clampSetting(key, value + d) });
    return (
      <View key={key} style={[styles.stepRow, !last && { borderBottomWidth: 1, borderBottomColor: colors.divider }]}>
        <AppText variant="body" weight="medium" tone="heading" style={styles.flex}>
          {label}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.decrease(label)}
          disabled={value <= LIMITS[key][0]}
          onPress={() => change(-STEP[key])}
          style={({ pressed }) => [
            styles.stepBtn,
            { borderColor: colors.inputBorder, opacity: value <= LIMITS[key][0] ? 0.4 : pressed ? 0.7 : 1 },
          ]}
        >
          <Ionicons name="remove" size={20} color={colors.textBody} />
        </Pressable>
        <AppText variant="body" weight="semibold" tone="heading" numeric style={styles.stepValue} accessibilityLiveRegion="polite">
          {format(value)}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.increase(label)}
          disabled={value >= LIMITS[key][1]}
          onPress={() => change(STEP[key])}
          style={({ pressed }) => [
            styles.stepBtn,
            { borderColor: colors.inputBorder, opacity: value >= LIMITS[key][1] ? 0.4 : pressed ? 0.7 : 1 },
          ]}
        >
          <Ionicons name="add" size={20} color={colors.textBody} />
        </Pressable>
      </View>
    );
  };

  return (
    <Screen title={t.title} narrow right={<HeaderIconButton icon="close" label={vi.common.close} onPress={close} />}>
      <View style={card}>
        <View style={styles.row}>
          <AppText variant="body" weight="semibold" tone="heading" style={styles.flex}>
            {t.withSchedule}
          </AppText>
          <Switch
            accessibilityLabel={t.withSchedule}
            value={prefs.withSchedule}
            onValueChange={(v) => setPomodoro({ withSchedule: v })}
            {...switchColors}
          />
        </View>
        <AppText variant="secondary" tone="muted">
          {t.withScheduleHelp}
        </AppText>
      </View>

      <View style={card}>
        <AppText variant="body" weight="semibold" tone="heading" accessibilityRole="header">
          {t.presetsTitle}
        </AppText>
        {POMODORO_PRESETS.map(({ id, lengths }, i) => {
          const selected = preset === id;
          const { name, reason } = t.presets[id];
          return (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${name}. ${reason}`}
              onPress={() => {
                setPomodoro(lengths);
                showToast(t.presetApplied(name));
              }}
              style={({ pressed }) => [
                styles.presetRow,
                i < POMODORO_PRESETS.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.divider },
                { opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={22}
                color={selected ? colors.primaryText : colors.textMuted}
                style={styles.presetIcon}
              />
              <View style={styles.flex}>
                <AppText variant="body" weight="semibold" tone="heading">
                  {name}
                </AppText>
                <AppText variant="secondary" tone="muted">
                  {reason}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={card}>
        <AppText variant="body" weight="semibold" tone="heading" accessibilityRole="header">
          {t.lengths}
        </AppText>
        {stepper('focusMin', t.focusMin, t.minutes)}
        {stepper('shortMin', t.shortMin, t.minutes)}
        {stepper('longMin', t.longMin, t.minutes)}
        {stepper('rounds', t.rounds, t.roundsValue, true)}
      </View>

      <View style={card}>
        <View style={styles.row}>
          <AppText variant="body" weight="semibold" tone="heading" style={styles.flex}>
            {t.autoBreak}
          </AppText>
          <Switch
            accessibilityLabel={t.autoBreak}
            value={prefs.autoBreak}
            onValueChange={(v) => setPomodoro({ autoBreak: v })}
            {...switchColors}
          />
        </View>
        <AppText variant="secondary" tone="muted">
          {t.autoBreakHelp}
        </AppText>
      </View>

      <Button label={t.resetDefaults} icon="refresh" variant="secondary" onPress={resetAll} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1, padding: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52 },
  stepBtn: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { minWidth: 72, textAlign: 'center' },
  presetRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.sm, minHeight: touchTarget },
  presetIcon: { marginTop: 1 },
});
