import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useInsets } from '../src/hooks/useInsets';
import { AppText } from '../src/components/AppText';
import { Button } from '../src/components/Button';
import { errorMessage } from '../src/components/QueryState';
import { clearAuthErrorFromAddress, dismissAuthError, useSessionStore } from '../src/features/auth/session';
import { isAppleSignInAvailable, signInWithApple, signInWithGoogle } from '../src/features/auth/signIn';
import { vi } from '../src/i18n/vi';
import { ApiError } from '../src/lib/api/supabase';
import { PRIVACY_URL } from '../src/lib/links';
import { useTheme } from '../src/theme/ThemeProvider';
import { spacing } from '../src/theme/tokens';

export default function SignIn() {
  const { colors } = useTheme();
  const insets = useInsets();
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Coming back from a failed Google/Apple sign-in on the web: say why instead of nothing.
  const redirectError = useSessionStore((s) => s.authError);
  const shownError = error ?? (redirectError ? errorMessage(new ApiError(redirectError)) : null);

  useEffect(() => {
    void isAppleSignInAvailable().then(setApple);
    clearAuthErrorFromAddress();
  }, []);

  const run = (which: 'apple' | 'google', fn: () => Promise<void>) => async () => {
    setBusy(which);
    setError(null);
    dismissAuthError();
    try {
      await fn();
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'auth_cancelled')) setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top + 80, paddingBottom: insets.bottom + spacing.xl }]}>
      <View style={styles.hero}>
        <View style={[styles.logo, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="pulse" size={36} color={colors.primaryText} />
        </View>
        <AppText variant="display" accessibilityRole="header">
          {vi.appName}
        </AppText>
        <AppText variant="body" tone="muted" style={styles.center}>
          {vi.auth.tagline}
        </AppText>
      </View>
      <View style={styles.actions}>
        {apple && (
          <Button
            label={vi.auth.apple}
            variant="secondary"
            loading={busy === 'apple'}
            disabled={busy !== null}
            icon={<Ionicons name="logo-apple" size={18} color={colors.textHeading} />}
            onPress={run('apple', signInWithApple)}
          />
        )}
        <Button
          label={vi.auth.google}
          variant="secondary"
          loading={busy === 'google'}
          disabled={busy !== null}
          icon={<Ionicons name="logo-google" size={16} color={colors.textHeading} />}
          onPress={run('google', signInWithGoogle)}
        />
        {shownError && (
          <AppText variant="secondary" tone="danger" style={styles.center} accessibilityRole="alert">
            {shownError}
          </AppText>
        )}
        {/* Google's consent screen points here: the home page must link to the policy. */}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={vi.auth.privacy}
          onPress={() => void Linking.openURL(PRIVACY_URL)}
          style={({ pressed }) => [styles.privacy, { opacity: pressed ? 0.7 : 1 }]}
        >
          <AppText variant="secondary" tone="muted" style={styles.underline}>
            {vi.auth.privacy}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: spacing.xl, justifyContent: 'space-between' },
  hero: { alignItems: 'center', gap: spacing.md },
  logo: { width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  actions: { gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
  privacy: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md },
  underline: { textDecorationLine: 'underline' },
});
