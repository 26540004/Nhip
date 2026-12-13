/**
 * Cài đặt › Khoá AI của bạn: each person uses AI with their own free Gemini key. The key is sent
 * once to the server, which tries it on Google and keeps it in Vault; the app shows only the
 * last 4 characters. Admins also decide whether people without a key may use the project's.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { HeaderIconButton } from '../../components/HeaderIconButton';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { showToast } from '../../components/Toast';
import { vi } from '../../i18n/vi';
import { useAiShared, useDeleteAiKey, useMyAiKey, useSaveAiKey, useSetAiShared } from '../../lib/api/aiKey';
import { ApiError } from '../../lib/api/supabase';
import { useIsAdmin } from '../../lib/errors/useAdmin';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';

const t = vi.aiKey;
const STUDIO_URL = 'https://aistudio.google.com/apikey';
const when = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function AiKeyScreen() {
  const { colors, radius } = useTheme();
  const isAdmin = useIsAdmin().data === true;
  const mine = useMyAiKey();
  const shared = useAiShared(isAdmin);
  const save = useSaveAiKey();
  const remove = useDeleteAiKey();
  const setShared = useSetAiShared();
  const [key, setKey] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }];
  const own = mine.data ?? null;
  const editing = !own || replacing;

  const submit = () => {
    if (!key.trim()) {
      setError(t.empty);
      return;
    }
    save.mutate(key, {
      onSuccess: () => {
        setKey('');
        setReplacing(false);
        showToast(t.saved);
      },
      onError: (e) => {
        const code = e instanceof ApiError ? e.code : 'internal';
        setError(vi.errors[code] ?? vi.errors.internal!);
      },
    });
  };

  return (
    <Screen title={t.title} subtitle={t.subtitle} narrow right={<HeaderIconButton icon="close" label={vi.common.close} onPress={close} />}>
      {own && !replacing && (
        <View style={card}>
          <View style={styles.inline}>
            <Ionicons name="key-outline" size={20} color={colors.success} />
            <AppText variant="body" weight="semibold" tone="heading" style={styles.flex}>
              {t.current(own.last4)}
            </AppText>
          </View>
          <AppText variant="meta" tone="muted">
            {t.checkedAt(when.format(new Date(own.checked_at)))}
          </AppText>
          <View style={styles.inline}>
            <Button label={t.replace} variant="secondary" onPress={() => setReplacing(true)} />
            <Button
              label={t.remove}
              variant="ghost"
              loading={remove.isPending}
              onPress={() =>
                remove.mutate(undefined, {
                  onSuccess: () => showToast(t.removed),
                  onError: () => showToast(vi.errors.internal!, { tone: 'error' }),
                })
              }
            />
          </View>
        </View>
      )}

      {editing && (
        <View style={card}>
          <TextField
            label={t.input}
            placeholder={t.placeholder}
            value={key}
            onChangeText={(v) => {
              setKey(v);
              if (error) setError(null);
            }}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            error={error}
          />
          <AppText variant="meta" tone="muted">
            {t.privacy}
          </AppText>
          <View style={styles.inline}>
            <Button label={t.save} icon="shield-checkmark-outline" loading={save.isPending} onPress={submit} />
            {replacing && (
              <Button label={vi.common.cancel} variant="ghost" onPress={() => (setReplacing(false), setKey(''), setError(null))} />
            )}
          </View>
        </View>
      )}

      {isAdmin && !own && (
        <AppText variant="secondary" tone="muted">
          {t.adminProjectKey}
        </AppText>
      )}

      <View style={card}>
        <AppText variant="body" weight="semibold" tone="heading" accessibilityRole="header">
          {t.how}
        </AppText>
        {t.steps.map((s, i) => (
          <View key={i} style={styles.step}>
            <AppText variant="body" weight="semibold" tone="primary" numeric style={styles.stepNo}>
              {i + 1}
            </AppText>
            <AppText variant="secondary" tone="body" style={styles.flex}>
              {s}
            </AppText>
          </View>
        ))}
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(STUDIO_URL)}
          style={({ pressed }) => [styles.inline, styles.link, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Ionicons name="open-outline" size={18} color={colors.primaryText} />
          <AppText variant="body" tone="primary" weight="semibold">
            {t.openStudio}
          </AppText>
        </Pressable>
      </View>

      {isAdmin && shared.data != null && (
        <View style={card}>
          <View style={styles.inline}>
            <AppText variant="body" weight="semibold" tone="heading" style={styles.flex}>
              {t.adminShared}
            </AppText>
            <Switch
              accessibilityLabel={t.adminShared}
              value={shared.data}
              onValueChange={(v) => setShared.mutate(v)}
              trackColor={{ true: colors.primary, false: colors.inputBorder }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF' } as object)}
            />
          </View>
          <AppText variant="secondary" tone="muted">
            {t.adminSharedHelp}
          </AppText>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1, padding: 14, gap: 10 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  step: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  stepNo: { width: 18 },
  link: { minHeight: 44 },
});
