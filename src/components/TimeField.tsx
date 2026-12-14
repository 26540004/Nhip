/**
 * Time field: a pill showing "08:00"; tapping opens a sheet with the clock picker (tick lines,
 * digital clock in the middle, every minute, tick sounds) and a "Gõ giờ" box for typing it
 * directly ("9:07", "907", "21h30"). Same on iPhone and web.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { vi } from '../i18n/vi';
import { formatHHmm, parseTypedTime } from '../lib/time/dial';
import { playTick, primeAudio } from '../lib/sound';
import { usePrefsStore } from '../stores/prefs';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, touchTarget } from '../theme/tokens';
import { textStyle } from '../theme/typography';
import { AppText } from './AppText';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { ClockPicker } from './ClockPicker';
import { noOutline } from '../theme/web';

function toMinutes(value: string | null): number {
  const parsed = value ? parseTypedTime(value.slice(0, 5)) : null;
  return parsed ?? 8 * 60;
}

export function TimeField({
  label,
  value,
  onChange,
  disabled,
  compact,
}: {
  label: string;
  value: string | null;
  onChange: (v: string) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { colors, fonts, radius } = useTheme();
  const { width } = useWindowDimensions();
  const sound = usePrefsStore((s) => s.sound.dialTicks);
  const setSound = usePrefsStore((s) => s.setSound);
  const [open, setOpen] = useState(false);
  const [total, setTotal] = useState(() => toMinutes(value));
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState(false);
  const [focused, setFocused] = useState(false);
  const shown = value ? value.slice(0, 5) : '--:--';

  const openSheet = () => {
    primeAudio();
    setTotal(toMinutes(value));
    setTyped('');
    setTypedError(false);
    setOpen(true);
  };
  const commit = () => {
    setOpen(false);
    const next = formatHHmm(total);
    if (next !== shown) onChange(next);
  };
  const onType = (text: string) => {
    setTyped(text);
    const p = parseTypedTime(text);
    setTypedError(text.trim() !== '' && p == null);
    if (p != null && p !== total) {
      if (sound) playTick('hour');
      setTotal(p);
    }
  };
  const dialSize = Math.min(280, width - 48);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={vi.timePicker.label(label, shown)}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={openSheet}
        style={({ pressed }) => [
          styles.pill,
          compact && styles.compact,
          {
            borderRadius: radius.input,
            backgroundColor: colors.inputBg,
            borderColor: colors.inputBorder,
            opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
          },
        ]}
      >
        <AppText variant="body" tone="heading" weight="medium" numeric>
          {shown}
        </AppText>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} label={label}>
        <View style={styles.headRow}>
          <AppText variant="section" style={styles.flex}>
            {label}
          </AppText>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: sound }}
            accessibilityLabel={sound ? vi.timePicker.soundOff : vi.timePicker.soundOn}
            onPress={() => {
              primeAudio();
              setSound({ dialTicks: !sound });
            }}
            hitSlop={4}
            style={styles.iconBtn}
          >
            <Ionicons name={sound ? 'volume-medium-outline' : 'volume-mute-outline'} size={22} color={colors.textMuted} />
          </Pressable>
        </View>

        <ClockPicker value={total} onChange={setTotal} onTick={sound ? playTick : undefined} size={dialSize} />

        <View style={styles.typeRow}>
          <AppText variant="secondary" weight="semibold" style={{ color: colors.textBody }}>
            {vi.timePicker.typeLabel}
          </AppText>
          <TextInput
            value={typed}
            onChangeText={onType}
            onSubmitEditing={commit}
            placeholder={vi.timePicker.typePlaceholder}
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.primaryText}
            inputMode="numeric"
            autoComplete="off"
            autoCorrect={false}
            returnKeyType="done"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            maxLength={8}
            accessibilityLabel={vi.timePicker.typeLabel}
            style={[
              textStyle('body', fonts),
              styles.input,
              {
                color: colors.textHeading,
                fontFamily: fonts.medium,
                backgroundColor: colors.inputBg,
                borderColor: typedError ? colors.danger : focused ? colors.primaryText : colors.inputBorder,
                borderRadius: radius.button,
              },
            ]}
          />
          <Button label={vi.timePicker.done} onPress={commit} large />
        </View>
        {typedError && (
          <AppText variant="meta" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
            {vi.timePicker.typeError}
          </AppText>
        )}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pill: {
    minWidth: 76,
    minHeight: touchTarget,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  compact: { minWidth: 68, paddingHorizontal: spacing.sm },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBtn: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  input: { flex: 1, minWidth: 0, height: 48, borderWidth: 1, paddingHorizontal: 14, ...noOutline },
});
