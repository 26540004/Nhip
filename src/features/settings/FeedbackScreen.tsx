/**
 * Cài đặt › Góp ý / Báo lỗi: anyone writes an idea or a bug (with an optional screenshot) to
 * the person who runs Nhịp. Senders see their own list; the admin sees everyone's, with the
 * sender's display name, and marks each one read or done.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { HeaderIconButton } from '../../components/HeaderIconButton';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { showToast } from '../../components/Toast';
import { vi } from '../../i18n/vi';
import {
  feedbackShotUrl,
  type FeedbackKind,
  type FeedbackRow,
  MESSAGE_MAX,
  type Shot,
  useAllFeedback,
  useMyFeedback,
  useSendFeedback,
  useSetFeedbackStatus,
} from '../../lib/api/feedback';
import { useIsAdmin } from '../../lib/errors/useAdmin';
import { pickImages } from '../../lib/media/images';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';

const t = vi.feedback;
const dateFmt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function FeedbackScreen() {
  const { colors, radius } = useTheme();
  const isAdmin = useIsAdmin().data === true;
  const mine = useMyFeedback(!isAdmin);
  const all = useAllFeedback(isAdmin);
  const send = useSendFeedback();
  const [kind, setKind] = useState<FeedbackKind>('idea');
  const [message, setMessage] = useState('');
  const [shot, setShot] = useState<Shot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }];

  const attach = async () => {
    const [asset] = await pickImages('library').catch(() => []);
    if (asset) setShot({ uri: asset.uri, width: asset.width, height: asset.height });
  };

  const submit = () => {
    if (!message.trim()) {
      setError(t.empty);
      return;
    }
    send.mutate(
      { kind, message, shot },
      {
        onSuccess: () => {
          setMessage('');
          setShot(null);
          showToast(t.sent);
        },
        onError: (e) => showToast(e instanceof Error && e.message === 'feedback_limit' ? t.limit : t.failed, { tone: 'error' }),
      },
    );
  };

  const list = isAdmin ? all.data : mine.data;
  return (
    <Screen title={t.title} subtitle={t.subtitle} narrow right={<HeaderIconButton icon="close" label={vi.common.close} onPress={close} />}>
      <View style={card}>
        <View style={styles.inline}>
          {(['idea', 'bug'] as const).map((k) => (
            <Chip
              key={k}
              label={t.kinds[k]}
              icon={k === 'idea' ? 'bulb-outline' : 'bug-outline'}
              selected={kind === k}
              onPress={() => setKind(k)}
            />
          ))}
        </View>
        <TextField
          label={t.message}
          placeholder={t.placeholder[kind]}
          value={message}
          onChangeText={(v) => {
            setMessage(v);
            if (error) setError(null);
          }}
          multiline
          maxLength={MESSAGE_MAX}
          error={error}
        />
        {shot ? (
          <View style={styles.shotRow}>
            <Image source={{ uri: shot.uri }} style={[styles.thumb, { borderColor: colors.border }]} accessibilityIgnoresInvertColors />
            <AppText variant="secondary" tone="muted" style={styles.flex}>
              {t.shotAttached}
            </AppText>
            <HeaderIconButton icon="close" label={t.removeShot} onPress={() => setShot(null)} />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => void attach()}
            style={({ pressed }) => [styles.attach, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Ionicons name="image-outline" size={20} color={colors.primaryText} />
            <AppText variant="body" tone="primary" weight="semibold">
              {t.attach}
            </AppText>
          </Pressable>
        )}
        <AppText variant="meta" tone="muted">
          {t.privacy}
        </AppText>
        <Button label={t.send} icon="send" loading={send.isPending} onPress={submit} />
      </View>

      <AppText variant="section" accessibilityRole="header">
        {isAdmin ? t.all : t.mine}
      </AppText>
      {list && list.length === 0 && (
        <AppText variant="secondary" tone="muted">
          {t.noneYet}
        </AppText>
      )}
      {list?.map((f) => (
        <FeedbackItem key={f.id} item={f} admin={isAdmin} sender={'sender' in f ? (f.sender as string | null) : null} />
      ))}
    </Screen>
  );
}

function FeedbackItem({ item, admin, sender }: { item: FeedbackRow; admin: boolean; sender: string | null }) {
  const { colors, radius } = useTheme();
  const setStatus = useSetFeedbackStatus();
  const date = dateFmt.format(new Date(item.created_at));
  const tone = item.status === 'new' ? colors.primaryText : item.status === 'done' ? colors.success : colors.textMuted;
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }]}
      accessibilityLabel={t.itemLabel(t.kinds[item.kind], t.status[item.status], date)}
    >
      <View style={styles.inline}>
        <Ionicons name={item.kind === 'idea' ? 'bulb-outline' : 'bug-outline'} size={18} color={colors.textMuted} />
        <AppText variant="meta" tone="muted" style={styles.flex}>
          {admin ? `${sender ?? t.someone} · ${date}` : date}
        </AppText>
        <AppText variant="meta" weight="semibold" style={{ color: tone }}>
          {t.status[item.status]}
        </AppText>
      </View>
      <AppText variant="body" tone="heading" numberOfLines={admin ? undefined : 4}>
        {item.message}
      </AppText>
      {item.screenshot_path && (
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            void feedbackShotUrl(item.screenshot_path!).then((url) => {
              if (url) void Linking.openURL(url);
            })
          }
          style={({ pressed }) => [styles.attach, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Ionicons name="image-outline" size={18} color={colors.primaryText} />
          <AppText variant="secondary" tone="primary" weight="semibold">
            {t.openShot}
          </AppText>
        </Pressable>
      )}
      {admin && item.status !== 'done' && (
        <View style={styles.inline}>
          {item.status === 'new' && <Chip label={t.markRead} onPress={() => setStatus.mutate({ id: item.id, status: 'read' })} />}
          <Chip label={t.markDone} onPress={() => setStatus.mutate({ id: item.id, status: 'done' })} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1, padding: 14, gap: 10 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  attach: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, alignSelf: 'flex-start' },
  shotRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  thumb: { width: 56, height: 56, borderRadius: 10, borderWidth: 1 },
});
