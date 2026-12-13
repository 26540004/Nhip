/**
 * Góp ý / Báo lỗi (migration 014): every user can send a message with an optional screenshot;
 * the sender sees their own list, the admin sees everyone's and marks them read/done.
 * Only what the user typed and chose is sent, plus app version and platform.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import { uploadLocal } from '../media/files';
import { fitWithin } from '../media/util';
import { newId } from './mutations';
import { currentUserId, requireSupabase } from './supabase';

export type FeedbackKind = 'idea' | 'bug';
export type FeedbackStatus = 'new' | 'read' | 'done';

export interface FeedbackRow {
  id: string;
  user_id: string;
  kind: FeedbackKind;
  message: string;
  screenshot_path: string | null;
  app_version: string | null;
  platform: string | null;
  status: FeedbackStatus;
  created_at: string;
}

const BUCKET = 'feedback';
const COLS = 'id, user_id, kind, message, screenshot_path, app_version, platform, status, created_at';
export const MESSAGE_MAX = 4000;

export interface Shot {
  uri: string;
  width: number;
  height: number;
}

/** ≤ 1600 px JPEG: readable text, small upload. */
async function compress(shot: Shot): Promise<string> {
  const ctx = ImageManipulator.manipulate(shot.uri);
  const size = fitWithin(shot.width, shot.height, 1600);
  if (size) ctx.resize(size);
  const ref = await ctx.renderAsync();
  return (await ref.saveAsync({ compress: 0.75, format: SaveFormat.JPEG })).uri;
}

export async function sendFeedback(input: { kind: FeedbackKind; message: string; shot?: Shot | null }): Promise<void> {
  const db = requireSupabase();
  const message = input.message.trim().slice(0, MESSAGE_MAX);
  let screenshot_path: string | null = null;
  if (input.shot) {
    const uid = await currentUserId();
    screenshot_path = `${uid}/${newId()}.jpg`;
    await uploadLocal(screenshot_path, await compress(input.shot), 'image/jpeg', BUCKET);
  }
  const platform = Platform.OS === 'web' || Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null;
  const { error } = await db.from('feedback').insert({
    kind: input.kind,
    message,
    screenshot_path,
    app_version: Constants.expoConfig?.version ?? null,
    platform,
  });
  if (error) throw new Error(error.message.includes('feedback_limit') ? 'feedback_limit' : error.message);
}

/** The signed-in user's own messages (RLS); for the admin this is everyone's, see useAllFeedback. */
export function useMyFeedback(enabled = true) {
  return useQuery({
    queryKey: ['feedback', 'mine'],
    enabled,
    queryFn: async () => {
      const uid = await currentUserId();
      const { data, error } = await requireSupabase()
        .from('feedback')
        .select(COLS)
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as FeedbackRow[];
    },
  });
}

/** Admin: every message with the sender's display name (never the email). */
export function useAllFeedback(enabled: boolean) {
  return useQuery({
    queryKey: ['feedback', 'all'],
    enabled,
    queryFn: async () => {
      const db = requireSupabase();
      const [rows, senders] = await Promise.all([
        db.from('feedback').select(COLS).order('created_at', { ascending: false }).limit(200),
        db.rpc('feedback_senders'),
      ]);
      if (rows.error) throw rows.error;
      const names = new Map<string, string | null>(
        ((senders.data ?? []) as { user_id: string; display_name: string | null }[]).map((s) => [s.user_id, s.display_name]),
      );
      return ((rows.data ?? []) as FeedbackRow[]).map((r) => ({ ...r, sender: names.get(r.user_id) ?? null }));
    },
  });
}

export function useSendFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: sendFeedback,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['feedback'] }),
  });
}

export function useSetFeedbackStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: FeedbackStatus }) => {
      const { error } = await requireSupabase().from('feedback').update({ status }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['feedback'] }),
  });
}

/** A short-lived link to a screenshot (sender or admin). */
export async function feedbackShotUrl(path: string): Promise<string | null> {
  const { data } = await requireSupabase().storage.from(BUCKET).createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
