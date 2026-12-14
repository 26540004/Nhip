/**
 * Cài đặt › Bong bóng nổi: open the floating bubble, choose how it opens Ghi nhanh
 * (chạm 2 lần — the default, hard to trigger by accident — nhấn giữ, chạm 1 lần), how to use it.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { HeaderIconButton } from '../../components/HeaderIconButton';
import { Screen } from '../../components/Screen';
import { showToast } from '../../components/Toast';
import { vi } from '../../i18n/vi';
import { BUBBLE_GESTURES, usePrefsStore } from '../../stores/prefs';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, touchTarget } from '../../theme/tokens';
import { bubbleSupported, openBubble } from '../bubble/bubble';

const t = vi.bubbleSettings;

export function BubbleSettingsScreen() {
  const { colors, radius } = useTheme();
  const gesture = usePrefsStore((s) => s.bubble.gesture);
  const setBubble = usePrefsStore((s) => s.setBubble);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }];

  const open = async () => {
    const ok = await openBubble().catch(() => false);
    if (!ok) showToast(vi.bubble.failed, { tone: 'error' });
  };

  return (
    <Screen title={t.title} narrow right={<HeaderIconButton icon="close" label={vi.common.close} onPress={close} />}>
      <View style={card}>
        <AppText variant="body">{t.intro}</AppText>
        {bubbleSupported ? (
          <Button label={t.open} icon="chatbubble-ellipses-outline" onPress={() => void open()} />
        ) : (
          <AppText variant="secondary" tone="warning">
            {t.unsupported}
          </AppText>
        )}
      </View>

      <View style={card}>
        <AppText variant="body" weight="semibold" tone="heading" accessibilityRole="header">
          {t.gestureTitle}
        </AppText>
        {BUBBLE_GESTURES.map((g, i) => {
          const selected = gesture === g;
          const { name, help } = t.gestures[g];
          return (
            <Pressable
              key={g}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${name}. ${help}`}
              onPress={() => {
                setBubble({ gesture: g });
                showToast(t.gestureSaved(name));
              }}
              style={({ pressed }) => [
                styles.option,
                i < BUBBLE_GESTURES.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.divider },
                { opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={22}
                color={selected ? colors.primaryText : colors.textMuted}
                style={styles.optionIcon}
              />
              <View style={styles.flex}>
                <AppText variant="body" weight="semibold" tone="heading">
                  {name}
                </AppText>
                <AppText variant="secondary" tone="muted">
                  {help}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={card}>
        <AppText variant="body" weight="semibold" tone="heading" accessibilityRole="header">
          {t.howTitle}
        </AppText>
        {t.how.map((line, i) => (
          <View key={line} style={styles.step}>
            <View style={[styles.stepNo, { backgroundColor: colors.primarySoft }]}>
              <AppText variant="secondary" weight="semibold" style={{ color: colors.onPrimarySoft }}>
                {i + 1}
              </AppText>
            </View>
            <AppText variant="body" style={styles.flex}>
              {line}
            </AppText>
          </View>
        ))}
        <AppText variant="secondary" tone="muted">
          {t.privacy}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1, padding: 14, gap: 10 },
  option: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.sm, minHeight: touchTarget },
  optionIcon: { marginTop: 1 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  stepNo: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
});
