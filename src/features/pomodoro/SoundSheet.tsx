/**
 * Pomodoro › Âm thanh: background sound (with a short preview and the volume) and the bell
 * that rings when a phase ends. Background sounds and bells are synthesised on the web; the
 * iPhone app rings with a Taptic pattern and a notification instead.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Chip } from '../../components/Chip';
import { Sheet } from '../../components/Sheet';
import { vi } from '../../i18n/vi';
import { primeAudio } from '../../lib/sound';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, touchTarget } from '../../theme/tokens';
import { ambientSupported, chime, previewAmbient } from './sound';
import { BELL_ORDER, SOUND_ORDER, usePomodoroStore } from './store';

const p = vi.pomodoro;

export function SoundSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const st = usePomodoroStore();
  const focusing = st.timer.running && st.timer.phase === 'focus';

  const row = (key: string, label: string, selected: boolean, onPick: () => void, onPreview: (() => void) | null) => (
    <View key={key} style={[styles.row, { borderBottomColor: colors.divider }]}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={label}
        onPress={onPick}
        style={({ pressed }) => [styles.pick, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Ionicons
          name={selected ? 'radio-button-on' : 'radio-button-off'}
          size={22}
          color={selected ? colors.primaryText : colors.textMuted}
        />
        <AppText variant="body" weight={selected ? 'semibold' : undefined} tone="heading" style={styles.flex}>
          {label}
        </AppText>
      </Pressable>
      {onPreview && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={p.preview(label)}
          onPress={onPreview}
          hitSlop={4}
          style={styles.previewBtn}
        >
          <Ionicons name="play-circle-outline" size={26} color={colors.primaryText} />
        </Pressable>
      )}
    </View>
  );

  return (
    <Sheet visible={visible} onClose={onClose} label={p.soundMenu}>
      <View style={styles.wrap}>
        <AppText variant="section" accessibilityRole="header">
          {p.sound}
        </AppText>
        {ambientSupported ? (
          <>
            {focusing && (
              <AppText variant="meta" tone="muted">
                {p.previewLive}
              </AppText>
            )}
            <View>
              {SOUND_ORDER.map((s) =>
                row(
                  s,
                  p.sounds[s],
                  st.sound === s,
                  () => {
                    primeAudio();
                    st.setSound(s);
                  },
                  s === 'off' || focusing
                    ? null
                    : () => {
                        primeAudio();
                        previewAmbient(s, st.volume);
                      },
                ),
              )}
            </View>
            <View style={styles.inline}>
              <AppText variant="secondary" tone="muted" style={styles.flex}>
                {p.volume}
              </AppText>
              {p.volumes.map((v) => (
                <Chip key={v.label} label={v.label} selected={Math.abs(st.volume - v.value) < 0.05} onPress={() => st.setVolume(v.value)} />
              ))}
            </View>
          </>
        ) : (
          <AppText variant="secondary" tone="muted">
            {p.soundWebOnly}
          </AppText>
        )}

        <AppText variant="section" accessibilityRole="header" style={styles.section}>
          {p.bellTitle}
        </AppText>
        <View>
          {BELL_ORDER.map((b) =>
            row(
              b,
              p.bells[b],
              st.bell === b,
              () => st.setBell(b),
              b === 'off' || !ambientSupported
                ? null
                : () => {
                    primeAudio();
                    chime(b);
                  },
            ),
          )}
        </View>
        {!ambientSupported && (
          <AppText variant="meta" tone="muted">
            {p.bellAppNote}
          </AppText>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  flex: { flex: 1 },
  section: { marginTop: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  pick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  previewBtn: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap', marginTop: spacing.xs },
});
