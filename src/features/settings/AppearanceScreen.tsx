/**
 * Cài đặt › Giao diện: Neow ⇄ Meiow, the pixel mascot (show/hide, name, when it appears),
 * the priority colours and the little sounds. Saved on this device only.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Chip } from '../../components/Chip';
import { HeaderIconButton } from '../../components/HeaderIconButton';
import { PriorityMark } from '../../components/PriorityMark';
import { Screen } from '../../components/Screen';
import { vi } from '../../i18n/vi';
import { playMeow, primeAudio } from '../../lib/sound';
import { MASCOT_NAME_MAX, mascotName, usePrefsStore } from '../../stores/prefs';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, type ThemeName, themes, touchTarget } from '../../theme/tokens';
import { textStyle } from '../../theme/typography';
import { PixelCat } from '../mascot/PixelCat';
import { noOutline } from '../../theme/web';

const a = vi.appearance;

export function AppearanceScreen() {
  const { colors, fonts, radius, name: active } = useTheme();
  const prefs = usePrefsStore();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  const switchColors = {
    trackColor: { true: colors.primary, false: colors.inputBorder },
    thumbColor: '#FFFFFF',
    ...({ activeThumbColor: '#FFFFFF' } as object),
  };

  return (
    <Screen title={a.title} narrow right={<HeaderIconButton icon="close" label={vi.common.close} onPress={close} />}>
      <View accessibilityRole="radiogroup" accessibilityLabel={a.pick} style={styles.themeGrid}>
        {(['neow', 'meiow'] as const).map((t) => (
          <ThemeCard key={t} name={t} selected={active === t} onPress={() => prefs.setTheme(t)} />
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }]}>
        <View style={styles.row}>
          {prefs.mascot.enabled && (
            <PixelCat
              px={3}
              label={a.catLabel(mascotName(prefs.mascot.names, active))}
              onPress={() => {
                primeAudio();
                playMeow();
              }}
            />
          )}
          <View style={styles.flex}>
            <AppText variant="body" weight="semibold" tone="heading" accessibilityRole="header">
              {a.mascotTitle[active]}
            </AppText>
            <AppText variant="meta" tone="muted">
              {a.mascotCaption[active]}
            </AppText>
          </View>
          <Switch
            accessibilityLabel={a.mascotShow}
            value={prefs.mascot.enabled}
            onValueChange={(v) => prefs.setMascot({ enabled: v })}
            {...switchColors}
          />
        </View>
        {prefs.mascot.enabled && (
          <>
            <View style={styles.row}>
              <AppText variant="secondary" weight="semibold" tone="heading">
                {a.name}
              </AppText>
              <TextInput
                value={prefs.mascot.names[active]}
                onChangeText={(v) => prefs.setMascotName(active, v)}
                placeholder={a.namePh}
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.primaryText}
                maxLength={MASCOT_NAME_MAX}
                accessibilityLabel={a.name}
                style={[
                  textStyle('body', fonts),
                  styles.input,
                  {
                    fontFamily: fonts.medium,
                    color: colors.textHeading,
                    backgroundColor: colors.inputBg,
                    borderColor: colors.inputBorder,
                    borderRadius: radius.input,
                  },
                ]}
              />
            </View>
            <View style={styles.whenBlock}>
              <AppText variant="secondary" weight="semibold" style={{ color: colors.textBody }}>
                {a.when}
              </AppText>
              <View style={styles.chips}>
                <Chip label={a.whenDone} selected={prefs.mascot.onDone} onPress={() => prefs.setMascot({ onDone: !prefs.mascot.onDone })} />
                <Chip
                  label={a.whenReturn}
                  selected={prefs.mascot.onReturn}
                  onPress={() => prefs.setMascot({ onReturn: !prefs.mascot.onReturn })}
                />
                <Chip
                  label={a.whenPomodoro}
                  selected={prefs.mascot.onPomodoro}
                  onPress={() => prefs.setMascot({ onPomodoro: !prefs.mascot.onPomodoro })}
                />
              </View>
            </View>
          </>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }]}>
        <AppText variant="body" weight="semibold" tone="heading" accessibilityRole="header">
          {a.priorityTitle}
        </AppText>
        <View style={styles.priorityGrid}>
          {([1, 2, 3] as const).map((p) => (
            <View
              key={p}
              accessible
              accessibilityLabel={`${vi.priority[p]}: ${a.priorityNames[p]}`}
              style={[styles.priorityTile, { backgroundColor: colors.priority[p].bg }]}
            >
              <PriorityMark priority={p} size={16} />
              <AppText variant="secondary" weight="bold" style={{ color: colors.priority[p].fg }}>
                {vi.priority[p]}
              </AppText>
              <AppText variant="meta" weight="semibold" style={{ color: colors.priority[p].fg }}>
                {a.priorityNames[p]}
              </AppText>
            </View>
          ))}
        </View>
        <AppText variant="meta" tone="muted">
          {a.priorityHelp}
        </AppText>
      </View>

      <View
        style={[styles.card, styles.soundCard, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }]}
      >
        <View style={styles.switchRow}>
          <AppText variant="secondary" weight="semibold" tone="heading" style={styles.flex}>
            {a.soundTicks}
          </AppText>
          <Switch
            accessibilityLabel={a.soundTicks}
            value={prefs.sound.dialTicks}
            onValueChange={(v) => {
              primeAudio();
              prefs.setSound({ dialTicks: v });
            }}
            {...switchColors}
          />
        </View>
        <View style={[styles.divider, { backgroundColor: colors.divider }]} />
        <View style={styles.switchRow}>
          <AppText variant="secondary" weight="semibold" tone="heading" style={styles.flex}>
            {a.soundMeow}
          </AppText>
          <Switch
            accessibilityLabel={a.soundMeow}
            value={prefs.sound.meow}
            onValueChange={(v) => {
              prefs.setSound({ meow: v });
              if (v) {
                primeAudio();
                playMeow();
              }
            }}
            {...switchColors}
          />
        </View>
      </View>

      <AppText variant="meta" tone="muted" style={styles.center}>
        {a.deviceOnly}
      </AppText>
    </Screen>
  );
}

/** One theme option: a tiny preview drawn in that theme's own colours. */
function ThemeCard({ name, selected, onPress }: { name: ThemeName; selected: boolean; onPress: () => void }) {
  const { colors, effects } = useTheme();
  const p = themes[name].colors;
  const glow = name === 'neow' ? { boxShadow: '0 0 10px rgba(124, 92, 255, 0.8)' } : null;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${a.themes[name].name}. ${a.themes[name].caption}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.themeCard,
        {
          backgroundColor: colors.surface,
          borderColor: selected ? colors.primaryText : colors.border,
          borderWidth: selected ? 2 : 1,
          padding: selected ? 9 : 10,
          opacity: pressed ? 0.85 : 1,
        },
        selected && effects.selected,
      ]}
    >
      <View style={[styles.preview, { backgroundColor: p.bg, borderColor: p.border }]}>
        <View style={[styles.previewTitle, { backgroundColor: p.textHeading }]} />
        <View style={[styles.previewRow, { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1 }]} />
        <View style={[styles.previewRow, { backgroundColor: p.workSoft }]} />
        <View style={[styles.previewDot, { backgroundColor: p.primary }, glow]} />
      </View>
      <AppText variant="body" weight="bold" tone="heading">
        {a.themes[name].name}
      </AppText>
      <AppText variant="meta" tone="muted">
        {a.themes[name].caption}
      </AppText>
      {selected && (
        <View style={[styles.check, { backgroundColor: colors.primary }]}>
          <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  themeGrid: { flexDirection: 'row', gap: 10 },
  themeCard: { flex: 1, borderRadius: 20, gap: 6 },
  preview: { height: 96, borderRadius: 14, borderWidth: 1, padding: 10, gap: 6 },
  previewTitle: { width: 54, height: 8, borderRadius: 4 },
  previewRow: { height: 20, borderRadius: 8 },
  previewDot: { position: 'absolute', right: 10, bottom: 8, width: 22, height: 22, borderRadius: 11 },
  check: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { borderWidth: 1, padding: 14, gap: 12 },
  soundCard: { paddingVertical: 6, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, minWidth: 0, height: touchTarget, borderWidth: 1, paddingHorizontal: 12, ...noOutline },
  whenBlock: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  priorityGrid: { flexDirection: 'row', gap: spacing.sm },
  priorityTile: { flex: 1, borderRadius: 14, padding: 10, alignItems: 'center', gap: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  divider: { height: 1 },
});
