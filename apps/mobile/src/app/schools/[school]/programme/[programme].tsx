import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { LinkRow, LoadError, Notice, Tag } from '@/components/schools/ui';
import { Button, Card, Screen, ScreenHeader, Text } from '@/components/ui';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { AWARD_ICON, byLevel, courseHref, schoolsApi, useMySchool, type ProgrammePage } from '@/lib/schools';

/** A programme: its course codes by level and semester where the school lists them, each with title and credits. */
export default function ProgrammeScreen() {
  const { school: id, programme: programmeId } = useLocalSearchParams<{ school: string; programme: string }>();
  const { t } = useTranslation('schools');
  const { mine, choose } = useMySchool();
  const [page, setPage] = useState<ProgrammePage | null>(null);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const load = useCallback(() => {
    schoolsApi
      .programme(id, programmeId)
      .then(setPage)
      .catch(() => setError(true));
  }, [id, programmeId]);
  useEffect(load, [load]);
  const retry = () => {
    setError(false);
    load();
  };

  if (error)
    return (
      <Screen withTabBar={false}>
        <ScreenHeader eyebrow={t('title').toUpperCase()} />
        <LoadError text={t('programme.loadFailed')} onRetry={retry} />
      </Screen>
    );
  if (!page)
    return (
      <Screen withTabBar={false}>
        <ScreenHeader eyebrow={t('title').toUpperCase()} />
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
      </Screen>
    );

  const { school, programme, courses } = page;
  const isMine = mine?.school?.id === id && mine.programme?.id === programme.id;
  const levels = byLevel(courses);
  // One unnamed group needs no heading.
  const plain = levels.length === 1 && levels[0]!.level === 0 && levels[0]!.semesters.length === 1;

  return (
    <Screen withTabBar={false}>
      <ScreenHeader eyebrow={school.short.toUpperCase()} title={school.name} />

      <View style={{ gap: Spacing.sm }}>
        <Text variant="title" accessibilityRole="header">
          {programme.name}
        </Text>
        <View style={styles.tags}>
          <Tag icon={AWARD_ICON[programme.award]} label={t(`school.awards.${programme.award}`)} />
          {programme.faculty && <Tag label={programme.faculty} />}
          {courses.length > 0 ? (
            <Tag icon="list-outline" label={t('school.courses', { count: courses.length })} />
          ) : (
            <Tag icon="time-outline" label={t('find.soon')} />
          )}
        </View>
        {isMine ? (
          <View style={styles.mine}>
            <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
            <Text variant="bodyStrong">{t('programme.isMine')}</Text>
          </View>
        ) : (
          <Button
            title={t('programme.setMine')}
            icon="bookmark"
            loading={saving}
            onPress={() => {
              setSaving(true);
              setSaveError(false);
              choose(id, programme.id)
                .catch(() => setSaveError(true))
                .finally(() => setSaving(false));
            }}
          />
        )}
        {saveError && <Notice kind="error" text={t('school.saveFailed')} />}
      </View>

      {!courses.length && (
        <Text variant="small" color={Colors.textSecondary}>
          {t('programme.none')}
        </Text>
      )}

      {levels.map(({ level, semesters }) => (
        <View key={level} style={{ gap: Spacing.sm }}>
          {!plain && (
            <Text variant="heading" accessibilityRole="header">
              {level ? t('programme.level', { level }) : t('programme.noLevel')}
            </Text>
          )}
          {semesters.map(({ semester, courses: list }) => (
            <View key={semester} style={{ gap: Spacing.xs }}>
              {!!semester && (
                <Text variant="label" color={Colors.textSecondary} accessibilityRole="header">
                  {t('programme.semester', { n: semester }).toUpperCase()}
                </Text>
              )}
              <Card style={styles.list}>
                {list.map((c, i) => {
                  const credits = c.credits !== undefined ? t('programme.credits', { count: c.credits }) : undefined;
                  return (
                    <LinkRow
                      key={c.code}
                      divider={i > 0}
                      badge={c.code}
                      title={c.title || t('programme.untitled')}
                      body={credits}
                      onPress={() => router.push(courseHref(id, c.code) as Href)}
                    />
                  );
                })}
              </Card>
            </View>
          ))}
        </View>
      ))}

      {programme.url && (
        <Pressable
          onPress={() => Linking.openURL(programme.url!).catch(() => {})}
          accessibilityRole="link"
          style={styles.textButton}>
          <Text variant="small" color={Colors.primaryPressed} style={styles.underline}>
            {t('programme.official')}
          </Text>
        </Pressable>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, minHeight: 44 },
  list: { padding: 0, overflow: 'hidden' },
  textButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  underline: { textDecorationLine: 'underline', fontFamily: Fonts.semibold },
});
