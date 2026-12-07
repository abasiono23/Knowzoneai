import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { LinearGradient } from '@/components/ui/gradient';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { formatNumber } from '@/i18n';
import { useKoraCard } from '@/lib/kora/look';
import { lessonMinutes, useWatchedLessons, type KoraLessonCard } from '@/lib/kora/lessons';

import { COVERS } from './lesson-card';

/**
 * One of Kora's lessons as a row in a list: her picture where a YouTube lesson has its thumbnail, and
 * "Lesson with Kora" where it has its channel. Used where her lessons sit among other things: a Future
 * skill's lessons, a university course's page, the long list of course lessons. Opens the lesson player.
 */
export function KoraLessonRow({ lesson, title }: { lesson: KoraLessonCard; /** Shown instead of the lesson's own title. */ title?: string }) {
  const { t } = useTranslation('videos');
  const watched = useWatchedLessons().has(lesson.id);
  const kora = useKoraCard(lesson.id);
  return (
    <Pressable
      onPress={() => router.push(`/kora/${lesson.id}` as Href)}
      accessibilityRole="button"
      accessibilityLabel={t('kora.open', { title: lesson.title })}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}>
      <LinearGradient colors={COVERS[lesson.group]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.thumb}>
        <Image source={kora} style={styles.kora} contentFit="contain" transition={0} accessible={false} />
        <View style={styles.badge}>
          <Text style={styles.badgeText} color="#160A4D">
            {t('kora.name')}
          </Text>
        </View>
        <View style={styles.minutes}>
          <Text color="#fff" style={{ fontSize: 11 }}>
            {t('kora.minutes', { n: formatNumber(lessonMinutes(lesson.seconds)) })}
          </Text>
        </View>
      </LinearGradient>
      <View style={{ flex: 1, gap: 3 }}>
        <Text variant="bodyStrong" numberOfLines={3} style={{ fontSize: 15, lineHeight: 20 }}>
          {title ?? lesson.title}
        </Text>
        <View style={styles.kind}>
          <Ionicons name={watched ? 'checkmark-circle' : 'school'} size={13} color={watched ? Colors.success : Colors.primary} />
          <Text variant="small" color={Colors.primary} style={{ fontSize: 12, flexShrink: 1 }}>
            {t('kora.lessonTag')} · {t('kora.english')}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'flex-start' },
  thumb: { width: 136, height: 77, borderRadius: Radius.md, backgroundColor: Colors.surfaceRaised, overflow: 'hidden' },
  kora: { position: 'absolute', right: 4, bottom: -2, width: 70, height: 75 },
  badge: { position: 'absolute', left: 6, top: 6, backgroundColor: '#FFD84D', borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 1 },
  badgeText: { fontFamily: Fonts.extrabold, fontSize: 11, lineHeight: 16 },
  kind: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  // The length sits at the start of the cover, clear of her face.
  minutes: {
    position: 'absolute',
    bottom: 5,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
});
