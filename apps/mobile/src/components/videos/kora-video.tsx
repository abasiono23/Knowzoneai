import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { LessonPlayer } from '@/components/kora/lesson-player';
import { Text } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { loadKoraLessonFrom, type KoraLesson } from '@/lib/kora/lessons';
import type { Video } from '@/lib/videos/types';

/** Whether a video is a Lesson with Kora (made from the student's notes), played by the Kora player. */
export const isKoraVideo = (v: Video): v is Video & { kora: { lesson: string } } => v.format === 'kora' && !!v.kora?.lesson;

/**
 * A student's video that is a Lesson with Kora: loads its lesson.json (from the API, or one of
 * Knowzone's own lessons in the demo) and plays it in the Kora player, full screen.
 */
export function KoraVideo({
  video,
  startAt,
  onTime,
  onClose,
  onMore,
  moreLabel,
}: {
  video: Video & { kora: { lesson: string } };
  startAt?: number;
  onTime?: (seconds: number) => void;
  onClose: () => void;
  onMore?: () => void;
  moreLabel?: string;
}) {
  const { t } = useTranslation('videos');
  const url = video.kora.lesson;
  const [lesson, setLesson] = useState<KoraLesson | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    loadKoraLessonFrom(url)
      .then((l) => live && setLesson(l))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [url, attempt]);

  if (lesson) return <LessonPlayer key={url} own lesson={lesson} startAt={startAt} onTime={onTime} onClose={onClose} onMore={onMore} moreLabel={moreLabel} />;
  return (
    <View style={styles.center}>
      {failed ? (
        <>
          <Text color="#fff" center>
            {t('kora.loadFailed')}
          </Text>
          <View style={{ flexDirection: 'row', gap: Spacing.xs }}>
            <Pressable
              onPress={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
              accessibilityRole="button"
              style={styles.pill}>
              <Text color="#fff">{t('watch.retry')}</Text>
            </Pressable>
            <Pressable onPress={onClose} accessibilityRole="button" style={styles.pill}>
              <Text color="#fff">{t('actions.goBack', { ns: 'common' })}</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <ActivityIndicator color="#fff" size="large" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: '#160A4D', alignItems: 'center', justifyContent: 'center', gap: Spacing.md, padding: Spacing.lg },
  pill: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: Radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
});
