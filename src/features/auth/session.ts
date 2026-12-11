import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { queryClient } from '../../lib/api/queryClient';
import { supabase } from '../../lib/api/supabase';
import { oauthErrorCode, oauthErrorFromUrl, stripOAuthErrorParams } from './oauthError';
import { sessionAfterRestore } from './offlineSession';

interface SessionState {
  session: Session | null;
  /** False until the stored session has been restored. */
  ready: boolean;
  /** Error code of a failed web sign-in redirect, shown once on the sign-in screen. */
  authError: string | null;
}

const isBrowser = (): boolean => Platform.OS === 'web' && typeof window !== 'undefined';

/** Read at startup, before routing replaces the address the sign-in redirect came back to. */
function redirectError(): string | null {
  if (!isBrowser()) return null;
  const e = oauthErrorFromUrl(window.location.href);
  return e ? oauthErrorCode(e) : null;
}

export const useSessionStore = create<SessionState>(() => ({ session: null, ready: !supabase, authError: redirectError() }));

/** Forget the sign-in error (the user is trying again). */
export function dismissAuthError(): void {
  if (useSessionStore.getState().authError) useSessionStore.setState({ authError: null });
}

/** Remove the error params from the address bar so a reload doesn't repeat the message. */
export function clearAuthErrorFromAddress(): void {
  if (!isBrowser()) return;
  const clean = stripOAuthErrorParams(window.location.href);
  if (clean !== window.location.href) window.history.replaceState(window.history.state, '', clean);
}

let started = false;

/** The session supabase-js saved on this device (read directly, no network). */
async function storedSession(): Promise<unknown> {
  try {
    const key = (supabase?.auth as unknown as { storageKey?: string } | undefined)?.storageKey;
    if (!key) return null;
    const raw = isBrowser() ? window.localStorage.getItem(key) : await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Restore the stored session and follow auth changes. Idempotent. */
export function startSessionListener(): void {
  if (started || !supabase) return;
  started = true;
  void supabase.auth.getSession().then(async ({ data, error }) => {
    const session = data.session ?? sessionAfterRestore({ session: null, error }, error ? await storedSession() : null);
    useSessionStore.setState({ session, ready: true });
  });
  supabase.auth.onAuthStateChange((event, session) => {
    // The initial state comes from getSession() above (which keeps an offline session).
    if (event === 'INITIAL_SESSION') return;
    const prev = useSessionStore.getState().session;
    useSessionStore.setState({ session, ready: true });
    // Another user (or sign-out) → drop cached data so nothing leaks between accounts.
    if (event === 'SIGNED_OUT' || (prev && session && prev.user.id !== session.user.id)) queryClient.clear();
  });
}

export function useSession(): SessionState {
  return useSessionStore();
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
  queryClient.clear();
}
