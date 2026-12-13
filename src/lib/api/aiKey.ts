/**
 * The user's own Gemini key (migration 015, Edge Function ai-key). The key goes straight to the
 * server, which tries it on Google and keeps it in Vault; the app only ever sees the last 4
 * characters. Admins also switch whether people without a key may use the project's key.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { invoke } from './functions';
import { ApiError, requireSupabase } from './supabase';

export interface MyAiKey {
  last4: string;
  checked_at: string;
}

export function useMyAiKey(enabled = true) {
  return useQuery({
    queryKey: ['ai-key'],
    enabled,
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('user_ai_keys').select('last4, checked_at').maybeSingle();
      if (error) return null; // before migration 015: no own keys yet
      return (data ?? null) as MyAiKey | null;
    },
  });
}

export function useAiShared(enabled = true) {
  return useQuery({
    queryKey: ['app-config', 'ai_shared'],
    enabled,
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('app_config').select('ai_shared').maybeSingle();
      if (error) return null;
      return Boolean((data as { ai_shared?: boolean } | null)?.ai_shared);
    },
  });
}

export function useSaveAiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => invoke<{ ok: true; last4: string }>('ai-key', { key: key.trim() }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ai-key'] }),
  });
}

export function useDeleteAiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await requireSupabase().functions.invoke('ai-key', { method: 'DELETE' });
      if (error) throw new ApiError('internal', error.message);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ai-key'] }),
  });
}

export function useSetAiShared() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (on: boolean) => {
      const { error } = await requireSupabase().from('app_config').update({ ai_shared: on }).eq('id', 1);
      if (error) throw new ApiError('internal', error.message);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['app-config'] }),
  });
}
