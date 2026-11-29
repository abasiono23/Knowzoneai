import * as Linking from 'expo-linking';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Heading, NotesSection } from '@/components/schools/notes-section';
import { LinkRow, LoadError, Tag } from '@/components/schools/ui';
import { UploadsSection } from '@/components/schools/uploads-section';
import { BookResult, VideoResult } from '@/components/search/everything';
import { Button, Card, Screen, ScreenHeader, Text } from '@/components/ui';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { materialHref, programmeHref, schoolsApi, type CoursePage } from '@/lib/schools';

/**
 * A course code, the heart of the schools area. In order: Knowzone's notes (or the tutor, when there are
 * none yet), free textbooks and videos that fit, the school's own course page, and what students and
 * lecturers have shared.
 */
export default function CourseCodeScreen() {
  const { school: id, code } = useLocalSearchParams<{ school: string; code: string }>();
  const { t } = useTranslation('schools');
  const [page, setPage] = useState<CoursePage | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    schoolsApi
      .course(id, code)
      .then(setPage)
      .catch(() => setError(true));
  }, [id, code]);
  useEffect(load, [load]);
  const retry = () => {
    setError(false);
    load();
  };

  if (error)
    return (
      <Screen withTabBar={false}>
        <ScreenHeader eyebrow={t('title').toUpperCase()} title={code} />
        <LoadError text={t('course.loadFailed')} onRetry={retry} />
      </Screen>
    );
  if (!page)
    return (
      <Screen withTabBar={false}>
        <ScreenHeader eyebrow={t('title').toUpperCase()} title={code} />
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
      </Screen>
    );

  const { school, course, programmes, books, videos } = page;

  return (
    <Screen withTabBar={false}>
      <ScreenHeader eyebrow={school.short.toUpperCase()} title={course.code} />

      <View style={{ gap: Spacing.sm }}>
        <Text variant="title" accessibilityRole="header">
          {course.title || t('programme.untitled')}
        </Text>
        <View style={styles.tags}>
          {course.credits !== undefined && <Tag icon="ribbon-outline" label={t('programme.credits', { count: course.credits })} />}
          {course.level !== undefined && <Tag icon="layers-outline" label={t('programme.level', { level: course.level })} />}
          {course.semester !== undefined && <Tag icon="calendar-outline" label={t('programme.semester', { n: course.semester })} />}
        </View>
        {programmes.length > 0 && (
          <View style={styles.partOf}>
            <Text variant="small" color={Colors.textSecondary}>
              {t('course.partOf')}
            </Text>
            {programmes.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => router.push(programmeHref(id, p.id) as Href)}
                accessibilityRole="link"
                accessibilityLabel={p.name}
                style={styles.programme}>
                <Text variant="small" color={Colors.primaryPressed} style={{ fontFamily: Fonts.semibold }}>
                  {p.name}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {/* The school's own course material: a link out to its site, never shown inside the app or copied. */}
      {course.materialUrl && (
        <View style={{ gap: 6 }}>
          <Button
            title={t('course.officialMaterial.title')}
            icon={school.inAppMaterial ? 'book' : 'open-outline'}
            // In the app's reader only for schools that have agreed to it; otherwise on the school's own site.
            onPress={() =>
              school.inAppMaterial
                ? router.push(materialHref(id, course.code) as Href)
                : Linking.openURL(course.materialUrl!).catch(() => {})
            }
          />
          <Text variant="small" color={Colors.textSecondary} center>
            {[course.materialSource, t(school.inAppMaterial ? 'course.officialMaterial.noteInApp' : 'course.officialMaterial.note')]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      )}

      {course.outline.length > 0 && (
        <View style={{ gap: Spacing.xs }}>
          <Text variant="label" color={Colors.textSecondary} accessibilityRole="header">
            {t('course.outline').toUpperCase()}
          </Text>
          {course.outline.map((line) => (
            <View key={line} style={styles.bullet}>
              <Text color={Colors.primary}>•</Text>
              <Text variant="small" style={{ flex: 1 }}>
                {line}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* 1. Knowzone notes */}
      <NotesSection page={page} />

      {/* 2. Free textbooks and videos */}
      <Card style={{ gap: Spacing.md }}>
        <Heading icon="library" title={t('course.material.title')} />
        {!books.length && !videos.length ? (
          <Text variant="small" color={Colors.textSecondary}>
            {t('course.material.none')}
          </Text>
        ) : (
          <>
            <Text variant="small" color={Colors.textSecondary}>
              {t('course.material.body')}
            </Text>
            {books.length > 0 && (
              <View style={{ gap: Spacing.sm }}>
                <Text variant="label" color={Colors.textSecondary} accessibilityRole="header">
                  {t('course.material.books').toUpperCase()}
                </Text>
                {books.map((b) => (
                  <BookResult key={b.id} book={b} />
                ))}
              </View>
            )}
            {videos.length > 0 && (
              <View style={{ gap: Spacing.sm }}>
                <Text variant="label" color={Colors.textSecondary} accessibilityRole="header">
                  {t('course.material.videos').toUpperCase()}
                </Text>
                {videos.map((v) => (
                  <VideoResult key={v.youtubeId} video={{ ...v, kind: 'shelf' }} />
                ))}
              </View>
            )}
          </>
        )}
      </Card>

      {/* 3. The school's own page */}
      {course.url && (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <LinkRow
            icon="open-outline"
            title={t('course.official.title')}
            body={t('course.official.body')}
            label={t('course.official.open', { code: course.code })}
            onPress={() => Linking.openURL(course.url!).catch(() => {})}
          />
        </Card>
      )}

      {/* 4. Shared by students and lecturers */}
      <UploadsSection school={id} code={course.code} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  partOf: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  programme: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  bullet: { flexDirection: 'row', gap: Spacing.xs },
});
