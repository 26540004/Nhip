import { useFonts } from 'expo-font';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { DarkTheme, DefaultTheme, router, SplashScreen, Stack, ThemeProvider as NavThemeProvider, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RecorderHost } from '../src/features/record/RecorderHost';
import { useUploadWorker } from '../src/lib/media/useUploadWorker';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ConfirmHost } from '../src/components/ConfirmHost';
import { ToastHost } from '../src/components/Toast';
import { SetupRequired } from '../src/features/auth/SetupRequired';
import { startSessionListener, useSession } from '../src/features/auth/session';
import { MascotHost } from '../src/features/mascot/MascotHost';
import { PomodoroHost } from '../src/features/pomodoro/PomodoroHost';
import { QuickAddSheet } from '../src/features/quick-add/QuickAddSheet';
import { useKeyboardShortcuts } from '../src/hooks/useKeyboardShortcuts';
import { useNotifications } from '../src/hooks/useNotifications';
import { useAutoSync } from '../src/hooks/useSync';
import { useSettings } from '../src/lib/api/queries';
import { useAdminReporter } from '../src/lib/errors/useAdmin';
import { warmServiceWorker } from '../src/lib/web/serviceWorker';
import { CrashScreen } from '../src/features/settings/CrashScreen';
import type { ErrorBoundaryProps } from 'expo-router';
import { QUERY_CACHE_BUSTER, queryClient, queryPersister } from '../src/lib/api/queryClient';
import { isSupabaseConfigured } from '../src/lib/api/supabase';
import { usePrefsHydrated, usePrefsStore } from '../src/stores/prefs';
import { BODY_FONTS, useDisplayFont } from '../src/theme/fonts';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync();
startSessionListener();
warmServiceWorker();

/** Last resort when a screen crashes: report it (admin only) and offer a retry. */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <CrashScreen {...props} />;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(BODY_FONTS);
  const { session, ready } = useSession();
  const hydrated = usePrefsHydrated();
  const themeName = usePrefsStore((s) => s.theme);
  // First frame waits for the saved theme and its title face (or its failure): no flashing.
  const display = useDisplayFont(hydrated ? themeName : null);
  useKeyboardShortcuts();

  const loaded = (fontsLoaded || Boolean(fontError)) && ready && hydrated && display.done;
  // Only the first frame waits: a later theme switch must not unmount the app while the new
  // title face downloads (titles use the bold body face meanwhile).
  const [booted, setBooted] = useState(false);
  if (loaded && !booted) setBooted(true);
  useEffect(() => {
    if (booted) void SplashScreen.hideAsync();
  }, [booted]);
  if (!booted && !loaded) return null;

  return (
    <ThemeProvider>
      <AppShell signedIn={Boolean(session)} />
    </ThemeProvider>
  );
}

function AppShell({ signedIn }: { signedIn: boolean }) {
  const { colors, glass } = useTheme();
  const navTheme = useMemo(() => {
    const base = colors.scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: colors.bg,
        card: colors.surface,
        border: colors.border,
        text: colors.textHeading,
        primary: colors.primaryText,
      },
    };
  }, [colors]);
  useWebChrome(colors.bg);
  const statusBar = colors.scheme === 'dark' ? 'light' : 'dark';

  // Build without Supabase env vars: explain what to configure instead of a broken app.
  if (!isSupabaseConfigured) {
    return (
      <SafeAreaProvider>
        <StatusBar style={statusBar} />
        <SetupRequired />
      </SafeAreaProvider>
    );
  }

  return (
    <GestureHandlerRootView style={[{ flex: 1 }, glass.screen]}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{
            persister: queryPersister,
            buster: QUERY_CACHE_BUSTER,
            // Signed storage URLs expire; never restore them from disk.
            dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && q.meta?.persist !== false },
          }}
          // Replay writes made offline (or before the app was closed).
          onSuccess={() => void queryClient.resumePausedMutations().then(() => queryClient.invalidateQueries())}
        >
          <NavThemeProvider value={navTheme}>
            <StatusBar style={statusBar} />
            <AppNavigator signedIn={signedIn} />
            {signedIn && <QuickAddSheet />}
            {signedIn && <AutoSync />}
            {signedIn && <RecorderHost />}
            {signedIn && <MascotHost />}
            {signedIn && <PomodoroHost />}
            <ConfirmHost />
            <ToastHost />
          </NavThemeProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Web: page background and the browser's toolbar colour follow the theme. */
function useWebChrome(bg: string) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', bg);
  }, [bg]);
}

/**
 * Routes. A signed-in user who has not finished onboarding is sent to /onboarding from any
 * other page (one redirect rule only — combining it with Stack.Protected loops). The
 * onboarding screens stay reachable afterwards ("Xem lại hướng dẫn bắt đầu").
 */
function AppNavigator({ signedIn }: { signedIn: boolean }) {
  const { colors } = useTheme();
  const settings = useSettings({ enabled: signedIn });
  const profile = settings.data?.profile;
  const needsOnboarding = signedIn && profile != null && !profile.onboarding_completed_at;
  const pathname = usePathname();
  useAdminReporter(signedIn);
  // Deep links / redirects to a protected page while onboarding is pending land on step 2.
  useEffect(() => {
    if (needsOnboarding && !pathname.startsWith('/onboarding'))
      router.replace({ pathname: '/onboarding/[step]', params: { step: 'google' } });
  }, [needsOnboarding, pathname]);
  // First sign-in without cached settings: wait briefly instead of flashing Today.
  if (signedIn && !settings.data && settings.isLoading) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="onboarding/index" />
        <Stack.Screen name="onboarding/[step]" options={{ gestureEnabled: false }} />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="task/[id]" />
        <Stack.Screen name="note/[id]" />
        <Stack.Screen name="search" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings/index" />
        <Stack.Screen name="settings/appearance" />
        <Stack.Screen name="settings/pomodoro" />
        <Stack.Screen name="settings/bubble" />
        <Stack.Screen name="settings/feedback" />
        <Stack.Screen name="settings/ai-key" />
        <Stack.Screen name="settings/collections" />
        <Stack.Screen name="settings/google" />
        <Stack.Screen name="settings/reminders" />
        <Stack.Screen name="settings/work-hours" />
        <Stack.Screen name="settings/timetable" />
        <Stack.Screen name="settings/study-windows" />
        <Stack.Screen name="settings/capacity" />
        <Stack.Screen name="settings/data" />
        <Stack.Screen name="settings/habits" />
        <Stack.Screen name="settings/claude" />
        <Stack.Screen name="plan" options={{ presentation: 'modal' }} />
        <Stack.Screen name="brief" />
        <Stack.Screen name="review" />
        <Stack.Screen name="record" options={{ gestureEnabled: false }} />
        <Stack.Screen name="viewer" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );
}

/** Google Calendar sync + local reminders / push registration (no UI). */
function AutoSync() {
  useAutoSync(true);
  useNotifications();
  useUploadWorker(true);
  return null;
}
