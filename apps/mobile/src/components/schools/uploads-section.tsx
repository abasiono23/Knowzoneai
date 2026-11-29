import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Text } from '@/components/ui';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { errorText } from '@/i18n/errors';
import {
  fileKind,
  fileSize,
  REPORT_REASONS,
  schoolsApi,
  UPLOAD_ICON,
  UPLOAD_KINDS,
  type CourseUpload,
  type ReportReason,
  type UploadKind,
} from '@/lib/schools';

import { Heading } from './notes-section';
import { Choice, LoadError, Notice, Sheet, SheetField, Tag, TickBox } from './ui';

const DEFAULT_MAX = 20 * 1024 * 1024;
const FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];
const FILE_NAME = /\.(pdf|jpe?g|png|webp|docx?|pptx?)$/i;

/**
 * What students and lecturers have shared for a course code, with a form to share a file (title, type
 * and a required rights box) and a way to report one. Files are checked on the server before they
 * appear; reported ones go to Knowzone staff.
 */
export function UploadsSection({ school, code }: { school: string; code: string }) {
  const { t } = useTranslation('schools');
  const [uploads, setUploads] = useState<CourseUpload[] | null>(null);
  const [maxBytes, setMaxBytes] = useState(DEFAULT_MAX);
  const [error, setError] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [reporting, setReporting] = useState<CourseUpload | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'info' | 'error'; text: string } | null>(null);

  const load = useCallback(() => {
    schoolsApi
      .uploads(school, code)
      .then((r) => {
        setUploads(r.uploads);
        setMaxBytes(r.limits.maxBytes);
      })
      .catch(() => setError(true));
  }, [school, code]);
  useEffect(load, [load]);
  const retry = () => {
    setError(false);
    load();
  };

  return (
    <Card style={{ gap: Spacing.md }}>
      <Heading icon="people" title={t('uploads.title')} />
      <Text variant="small" color={Colors.textSecondary}>
        {t('uploads.body', { code })}
      </Text>
      <Button title={t('uploads.share')} icon="cloud-upload" onPress={() => setSharing(true)} />
      {message && <Notice kind={message.kind} text={message.text} />}

      {error ? (
        <LoadError text={t('uploads.loadFailed')} onRetry={retry} />
      ) : !uploads ? (
        <ActivityIndicator color={Colors.primary} />
      ) : !uploads.length ? (
        <Text variant="small" color={Colors.textSecondary}>
          {t('uploads.none', { code })}
        </Text>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {uploads.map((u) => (
            <UploadRow
              key={u.id}
              upload={u}
              onReport={() => setReporting(u)}
              onMessage={setMessage}
              onGone={() => setUploads((list) => list?.filter((x) => x.id !== u.id) ?? null)}
            />
          ))}
        </View>
      )}

      <View style={{ gap: 2 }}>
        <Text variant="small" color={Colors.textMuted}>
          {t('uploads.checked')}
        </Text>
        <Pressable
          onPress={() => router.push('/legal/copyright')}
          accessibilityRole="link"
          style={styles.textLink}>
          <Text variant="small" color={Colors.primaryPressed} style={styles.underline}>
            {t('uploads.takedown')}
          </Text>
        </Pressable>
      </View>

      <ShareSheet
        visible={sharing}
        school={school}
        code={code}
        maxBytes={maxBytes}
        onClose={() => setSharing(false)}
        onShared={(upload) => {
          setSharing(false);
          setUploads((list) => [upload, ...(list ?? [])]);
          setMessage(
            upload.status === 'live'
              ? { kind: 'success', text: t('shareSheet.doneLive', { code }) }
              : { kind: 'info', text: t('shareSheet.doneHeld') },
          );
        }}
      />
      <ReportSheet
        upload={reporting}
        onClose={() => setReporting(null)}
        onSent={(id) => {
          setReporting(null);
          setUploads((list) => list?.map((x) => (x.id === id ? { ...x, reported: true } : x)) ?? null);
          setMessage({ kind: 'success', text: t('reportSheet.done') });
        }}
      />
    </Card>
  );
}

function UploadRow({
  upload: u,
  onReport,
  onGone,
  onMessage,
}: {
  upload: CourseUpload;
  onReport: () => void;
  onGone: () => void;
  onMessage: (m: { kind: 'info' | 'error'; text: string }) => void;
}) {
  const { t, i18n } = useTranslation('schools');
  const { t: tc } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const date = new Date(u.createdAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });

  const open = () => {
    if (!u.url) return onMessage({ kind: 'info', text: t('uploads.demo') });
    Linking.openURL(u.url).catch(() => onMessage({ kind: 'error', text: t('uploads.failed') }));
  };
  const remove = async () => {
    if (!confirming) return setConfirming(true);
    setBusy(true);
    try {
      await schoolsApi.remove(u.id);
      onGone();
    } catch (e) {
      onMessage({ kind: 'error', text: errorText(e, t('uploads.failed')) });
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <View style={styles.upload}>
      <View style={styles.uploadTop}>
        <View style={styles.fileIcon}>
          <Ionicons name={UPLOAD_ICON[u.kind]} size={20} color={Colors.primary} />
          <Text style={styles.fileKind}>{fileKind(u.mimeType)}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="bodyStrong" style={{ fontSize: 15, lineHeight: 21 }}>
            {u.title}
          </Text>
          <View style={styles.tags}>
            <Tag label={t(`uploads.kinds.${u.kind}`)} color={Colors.primaryPressed} />
            {u.lecturer && <Tag icon="school" label={t('uploads.lecturer')} color={Colors.success} />}
          </View>
          <Text variant="small" color={Colors.textSecondary} style={{ fontSize: 13 }}>
            {[u.mine ? t('uploads.you') : t('uploads.by', { name: u.by }), date, fileSize(u.size)].join(' · ')}
          </Text>
        </View>
      </View>

      {u.status === 'held' && <Notice kind="info" text={t('uploads.held')} />}
      {u.status === 'removed' && <Notice kind="error" text={t('uploads.removed')} />}

      <View style={styles.actions}>
        {u.status !== 'removed' && <RowAction icon="open-outline" label={t('uploads.open')} a11y={`${t('uploads.open')}: ${u.title}`} onPress={open} />}
        {u.mine ? (
          <RowAction
            icon="trash-outline"
            label={confirming ? t('uploads.deleteConfirm') : tc('actions.delete')}
            a11y={`${confirming ? t('uploads.deleteConfirm') : tc('actions.delete')}: ${u.title}`}
            danger
            disabled={busy}
            onPress={remove}
          />
        ) : u.reported ? (
          <View style={styles.action}>
            <Ionicons name="flag" size={16} color={Colors.textMuted} />
            <Text variant="small" color={Colors.textMuted} style={{ fontFamily: Fonts.semibold }}>
              {t('uploads.reported')}
            </Text>
          </View>
        ) : (
          <RowAction icon="flag-outline" label={t('uploads.report')} a11y={`${t('uploads.report')}: ${u.title}`} onPress={onReport} />
        )}
      </View>
    </View>
  );
}

function RowAction({
  icon,
  label,
  a11y,
  danger,
  disabled,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  a11y: string;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const color = danger ? Colors.danger : Colors.primaryPressed;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [styles.action, styles.actionButton, (pressed || disabled) && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={16} color={color} />
      <Text variant="small" color={color} style={{ fontFamily: Fonts.bold }}>
        {label}
      </Text>
    </Pressable>
  );
}

type Picked = { uri: string; name: string; size: number; mimeType?: string };

function ShareSheet({
  visible,
  school,
  code,
  maxBytes,
  onClose,
  onShared,
}: {
  visible: boolean;
  school: string;
  code: string;
  maxBytes: number;
  onClose: () => void;
  onShared: (upload: CourseUpload) => void;
}) {
  const { t } = useTranslation('schools');
  const { t: tc } = useTranslation();
  const [file, setFile] = useState<Picked | null>(null);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<UploadKind | null>(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mb = Math.round(maxBytes / (1024 * 1024));
  const ready = !!file && title.trim().length >= 3 && !!kind && rights;

  const close = () => {
    if (busy) return;
    setFile(null);
    setTitle('');
    setKind(null);
    setRights(false);
    setError(null);
    onClose();
  };

  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: FILE_TYPES, copyToCacheDirectory: true });
    if (res.canceled) return;
    const a = res.assets[0]!;
    if (!FILE_NAME.test(a.name)) return setError(t('shareSheet.wrongType'));
    if ((a.size ?? 0) > maxBytes) return setError(t('shareSheet.tooBig', { mb }));
    setError(null);
    setFile({ uri: a.uri, name: a.name, size: a.size ?? 0, mimeType: a.mimeType });
    // The file's name is a fair first title; the student can change it.
    if (!title.trim()) setTitle(a.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 120));
  };

  const send = async () => {
    if (!file || !kind || !rights) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('title', title.trim());
      form.append('kind', kind);
      form.append('rights', 'true');
      // A Blob on the web; a { uri, name, type } descriptor on phones.
      const part =
        Platform.OS === 'web'
          ? await (await fetch(file.uri)).blob()
          : ({ uri: file.uri, name: file.name, type: file.mimeType || 'application/octet-stream' } as unknown as Blob);
      form.append('file', part, file.name);
      const { upload } = await schoolsApi.share(school, code, form);
      setBusy(false);
      setFile(null);
      setTitle('');
      setKind(null);
      setRights(false);
      onShared(upload);
    } catch (e) {
      setBusy(false);
      setError(errorText(e, t('shareSheet.failed')));
    }
  };

  return (
    <Sheet visible={visible} title={t('shareSheet.title', { code })} onClose={close}>
      <View style={{ gap: 6 }}>
        <Text variant="bodyStrong" style={{ fontSize: 14 }}>
          {t('shareSheet.file')}
        </Text>
        {file && (
          <View style={styles.picked}>
            <Ionicons name="document-attach" size={20} color={Colors.primary} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 14 }}>
                {file.name}
              </Text>
              <Text variant="small" color={Colors.textSecondary} style={{ fontSize: 12 }}>
                {fileSize(file.size)}
              </Text>
            </View>
          </View>
        )}
        <Button
          title={file ? t('shareSheet.change') : t('shareSheet.choose')}
          variant="secondary"
          icon="attach"
          onPress={pick}
        />
        <Text variant="small" color={Colors.textMuted}>
          {t('shareSheet.fileHint', { mb })}
        </Text>
      </View>

      <SheetField
        label={t('shareSheet.name')}
        value={title}
        onChangeText={setTitle}
        placeholder={t('shareSheet.namePlaceholder')}
        maxLength={120}
      />

      <View style={{ gap: 6 }}>
        <Text variant="bodyStrong" style={{ fontSize: 14 }}>
          {t('shareSheet.kind')}
        </Text>
        <View accessibilityRole="radiogroup" style={styles.choices}>
          {UPLOAD_KINDS.map((k) => (
            <Choice key={k} label={t(`uploads.kinds.${k}`)} selected={kind === k} onPress={() => setKind(k)} />
          ))}
        </View>
      </View>

      <View style={styles.rights}>
        <TickBox checked={rights} onChange={setRights} label={t('shareSheet.rights')} />
        <Text variant="small" color={Colors.textSecondary}>
          {t('shareSheet.rightsHint')}
        </Text>
      </View>

      {error && <Notice kind="error" text={error} />}
      <Button title={t('shareSheet.send')} icon="cloud-upload" disabled={!ready} loading={busy} onPress={send} />
      <Button title={tc('actions.cancel')} variant="ghost" onPress={close} />
    </Sheet>
  );
}

function ReportSheet({
  upload,
  onClose,
  onSent,
}: {
  upload: CourseUpload | null;
  onClose: () => void;
  onSent: (id: string) => void;
}) {
  const { t } = useTranslation('schools');
  const { t: tc } = useTranslation();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setReason(null);
    setDetails('');
    setError(null);
    onClose();
  };
  const send = async () => {
    if (!upload || !reason) return;
    setBusy(true);
    setError(null);
    try {
      await schoolsApi.report(upload.id, reason, details.trim());
      setBusy(false);
      setReason(null);
      setDetails('');
      onSent(upload.id);
    } catch (e) {
      setBusy(false);
      setError(errorText(e, t('reportSheet.failed')));
    }
  };

  return (
    <Sheet visible={!!upload} title={t('reportSheet.title')} onClose={close}>
      {upload && (
        <View style={styles.picked}>
          <Ionicons name={UPLOAD_ICON[upload.kind]} size={20} color={Colors.primary} />
          <Text variant="bodyStrong" style={{ flex: 1, fontSize: 14 }}>
            {upload.title}
          </Text>
        </View>
      )}
      <View style={{ gap: 6 }}>
        <Text variant="bodyStrong" style={{ fontSize: 14 }}>
          {t('reportSheet.reason')}
        </Text>
        <View accessibilityRole="radiogroup" style={{ gap: 6 }}>
          {REPORT_REASONS.map((r) => {
            const on = reason === r;
            return (
              <Pressable
                key={r}
                onPress={() => setReason(r)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t(`reportSheet.reasons.${r}`)}
                style={[styles.reason, on && styles.reasonOn]}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? Colors.primary : Colors.textMuted} />
                <Text style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>{t(`reportSheet.reasons.${r}`)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <SheetField label={t('reportSheet.details')} value={details} onChangeText={setDetails} maxLength={1000} multiline />
      {reason === 'copyright' && (
        <Pressable
          onPress={() => {
            close();
            router.push('/legal/copyright');
          }}
          accessibilityRole="link"
          style={styles.textLink}>
          <Text variant="small" color={Colors.primaryPressed} style={styles.underline}>
            {t('reportSheet.owner')}
          </Text>
        </Pressable>
      )}
      {error && <Notice kind="error" text={error} />}
      <Button title={t('reportSheet.send')} variant="danger" icon="flag" disabled={!reason} loading={busy} onPress={send} />
      <Button title={tc('actions.cancel')} variant="ghost" onPress={close} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  upload: { gap: Spacing.xs, padding: Spacing.sm, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border },
  uploadTop: { flexDirection: 'row', gap: Spacing.sm },
  fileIcon: {
    width: 48,
    height: 56,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: Colors.primarySoft,
  },
  fileKind: { fontFamily: Fonts.bold, fontSize: 10, lineHeight: 12, color: Colors.primaryPressed, letterSpacing: 0.5 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: Spacing.sm },
  actionButton: { borderRadius: Radius.pill, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  textLink: { minHeight: 44, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline', fontFamily: Fonts.semibold },
  picked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
  },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  rights: { gap: 4, padding: Spacing.sm, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.borderStrong },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 48,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  reasonOn: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
});
