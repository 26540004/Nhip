/**
 * Month calendar in a sheet: jump to any day in two taps (Lịch, hạn chót, khối lịch).
 * Weeks start on Monday; today is ringed, the chosen day filled.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { vi } from '../i18n/vi';
import { addMonths, inMonth, monthGrid, monthOf, type YearMonth } from '../lib/time/monthGrid';
import { type DateKey, weekdayOfKey } from '../lib/time/tz';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, touchTarget } from '../theme/tokens';
import { AppText } from './AppText';
import { Chip } from './Chip';
import { HeaderIconButton } from './HeaderIconButton';
import { Sheet } from './Sheet';

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function DatePickerSheet({
  visible,
  value,
  today,
  onPick,
  onClose,
  title = vi.datePicker.title,
  minDate,
}: {
  visible: boolean;
  value: DateKey | null;
  today: DateKey;
  onPick: (key: DateKey) => void;
  onClose: () => void;
  title?: string;
  /** Days before this are disabled (e.g. moving a block into the past). */
  minDate?: DateKey;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} label={title}>
      {visible && <MonthView key={value ?? today} value={value} today={today} onPick={onPick} title={title} minDate={minDate} />}
    </Sheet>
  );
}

function MonthView({
  value,
  today,
  onPick,
  title,
  minDate,
}: {
  value: DateKey | null;
  today: DateKey;
  onPick: (key: DateKey) => void;
  title: string;
  minDate?: DateKey;
}) {
  const { colors } = useTheme();
  const [ym, setYm] = useState<YearMonth>(() => monthOf(value ?? today));
  const days = monthGrid(ym);
  const weeks = Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7));

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <AppText variant="section" style={styles.flex}>
          {title}
        </AppText>
        <Chip label={vi.datePicker.today} onPress={() => onPick(today)} />
      </View>
      <View style={styles.monthRow}>
        <HeaderIconButton icon="chevron-back" label={vi.datePicker.prevMonth} onPress={() => setYm((m) => addMonths(m, -1))} />
        <AppText variant="body" weight="semibold" tone="heading" style={styles.monthTitle} accessibilityRole="header">
          {vi.calendar.month(ym.month, ym.year)}
        </AppText>
        <HeaderIconButton icon="chevron-forward" label={vi.datePicker.nextMonth} onPress={() => setYm((m) => addMonths(m, 1))} />
      </View>
      <View style={styles.week}>
        {WEEK_ORDER.map((d) => (
          <AppText key={d} variant="meta" tone="muted" style={styles.cellText}>
            {vi.weekdaysShort[d]}
          </AppText>
        ))}
      </View>
      {weeks.map((week, i) => (
        <View key={i} style={styles.week}>
          {week.map((key) => {
            const selected = key === value;
            const isToday = key === today;
            const outside = !inMonth(key, ym);
            const disabled = minDate != null && key < minDate;
            const [y, m, d] = key.split('-').map(Number) as [number, number, number];
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={`${vi.datePicker.day(vi.weekdays[weekdayOfKey(key)], d, m, y)}${isToday ? `, ${vi.datePicker.todayMark}` : ''}`}
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => onPick(key)}
                style={({ pressed }) => [styles.cell, { opacity: disabled ? 0.3 : pressed ? 0.7 : 1 }]}
              >
                <View
                  style={[
                    styles.dayCircle,
                    selected && { backgroundColor: colors.primary },
                    !selected && isToday && { borderWidth: 1.5, borderColor: colors.primaryText },
                  ]}
                >
                  <AppText
                    variant="body"
                    numeric
                    weight={selected || isToday ? 'semibold' : undefined}
                    style={{ color: selected ? colors.onPrimary : outside ? colors.textMuted : colors.textHeading }}
                  >
                    {d}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  monthTitle: { flex: 1, textAlign: 'center' },
  week: { flexDirection: 'row' },
  cellText: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
