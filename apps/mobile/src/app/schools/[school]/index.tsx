import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { LinkRow, LoadError, Notice, SearchInput, Tag } from '@/components/schools/ui';
import { Button, Card, Screen, ScreenHeader, Text } from '@/components/ui';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import {
  AWARD_ICON,
  courseHref,
  programmeHref,
  schoolsApi,
  useMySchool,
  type CourseRow,
  type SchoolPage,
} from '@/lib/schools';

/** A school: make it yours, find a course by its code or title, or pick a programme (grouped by award). */
export default function SchoolScreen() {
  const { school: id } = useLocalSearchParams<{ school: string }>();
  const { t, i18n } = useTranslation('schools');
  const { mine, choose, clear } = useMySchool();
  const [page, setPage] = useState<SchoolPage | null>(null);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const load = useCallback(() => {
    schoolsApi
      .school(id)
      .then(setPage)
      .catch(() => setError(true));
  }, [id]);
  useEffect(load, [load]);
  const retry = () => {
    setError(false);
    load();
  };

  // Course search, a moment after typing stops.
  const [input, setInput] = useState('');
  const [found, setFound] = useState<{ q: string; courses: CourseRow[]; total: number } | null>(null);
  useEffect(() => {
    const q = input.trim();
    // Shorter than two letters: nothing is asked, and what was found before isn't shown (it's for another search).
    if (q.length < 2) return;
    let stale = false;
    const timer = setTimeout(() => {
      schoolsApi
        .courses(id, q)
        .then((r) => !stale && setFound({ q, ...r }))
        .catch(() => !stale && setFound({ q, courses: [], total: 0 }));
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [id, input]);

  const isMine = mine?.school?.id === id;
  const setMine = (on: boolean) => {
    setSaving(true);
    setSaveError(false);
    (on ? choose(id) : clear())
      .catch(() => setSaveError(true))
      .finally(() => setSaving(false));
  };

  if (error)
    return (
      <Screen withTabBar={false}>
        <ScreenHeader eyebrow={t('title').toUpperCase()} />
        <LoadError text={t('school.loadFailed')} onRetry={retry} />
      </Screen>
    );
  if (!page)
    return (
      <Screen withTabBar={false}>
        <ScreenHeader eyebrow={t('title').toUpperCase()} />
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
      </Screen>
    );

  const { school, awards } = page;
  const searching = input.trim().length >= 2;
  // The school is listed, but its course list isn't in yet: no codes to search, share files for or set as yours.
  const soon = !school.programmes && !school.courses;

  return (
    <Screen withTabBar={false}>
      <ScreenHeader eyebrow={school.country.toUpperCase()} title={school.short} />

      <View style={{ gap: Spacing.sm }}>
        <Text variant="title" accessibilityRole="header">
          {school.name}
        </Text>
        <View style={styles.tags}>
          {school.open && <Tag icon="globe-outline" label={t('find.open')} />}
          {soon ? (
            <Tag icon="time-outline" label={t('find.soon')} />
          ) : (
            <>
              {school.programmes > 0 && <Tag icon="ribbon-outline" label={t('find.programmes', { count: school.programmes })} />}
              {school.courses > 0 && <Tag icon="list-outline" label={t('school.courses', { count: school.courses })} />}
            </>
          )}
        </View>
        {isMine ? (
          <View style={styles.mine}>
            <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {t('school.isMine')}
            </Text>
            <Pressable
              onPress={() => setMine(false)}
              disabled={saving}
              accessibilityRole="button"
              style={styles.textButton}>
              <Text variant="small" color={Colors.primaryPressed} style={styles.underline}>
                {t('school.removeMine')}
              </Text>
            </Pressable>
          </View>
        ) : (
          <Button title={t('school.setMine')} icon="bookmark" loading={saving} onPress={() => setMine(true)} />
        )}
        {saveError && <Notice kind="error" text={t('school.saveFailed')} />}
      </View>

      {soon && (
        <Card style={{ gap: Spacing.sm }}>
          <Text variant="heading" accessibilityRole="header">
            {t('find.soon')}
          </Text>
          <Text variant="small" color={Colors.textSecondary}>
            {t('school.soonBody')}
          </Text>
          <Button title={t('school.askKora')} variant="secondary" icon="chatbubble-ellipses" onPress={() => router.push('/tutor/new')} />
        </Card>
      )}

      {!soon && (
      <View style={{ gap: Spacing.sm }}>
        <SearchInput
          value={input}
          onChangeText={setInput}
          label={t('school.searchCourses')}
          autoCapitalize="characters"
        />
        {!searching ? (
          <Text variant="small" color={Colors.textMuted}>
            {t('school.searchHint')}
          </Text>
        ) : !found || found.q !== input.trim() ? (
          <ActivityIndicator color={Colors.primary} />
        ) : !found.courses.length ? (
          <Text variant="small" color={Colors.textSecondary}>
            {t('school.noCourses', { q: found.q })}
          </Text>
        ) : (
          <>
            <Text variant="small" color={Colors.textSecondary} accessibilityLiveRegion="polite">
              {t('school.found', { count: found.total })}
            </Text>
            <Card style={styles.list}>
              {found.courses.map((c, i) => (
                <LinkRow
                  key={c.code}
                  divider={i > 0}
                  badge={c.code}
                  title={c.title || t('programme.untitled')}
                  body={c.credits !== undefined ? t('programme.credits', { count: c.credits }) : undefined}
                  onPress={() => router.push(courseHref(id, c.code) as Href)}
                />
              ))}
            </Card>
          </>
        )}
      </View>
      )}

      {!searching && !soon && (
        <View style={{ gap: Spacing.md }}>
          <Text variant="heading" accessibilityRole="header">
            {t('school.programmes')}
          </Text>
          {!awards.length && (
            <Text variant="small" color={Colors.textSecondary}>
              {t('school.noProgrammes')}
            </Text>
          )}
          {awards.map((group) => (
            <View key={group.award} style={{ gap: Spacing.xs }}>
              <View style={styles.award}>
                <Ionicons name={AWARD_ICON[group.award]} size={16} color={Colors.textSecondary} />
                <Text variant="label" color={Colors.textSecondary} accessibilityRole="header">
                  {t(`school.awards.${group.award}`).toUpperCase()}
                </Text>
              </View>
              <Card style={styles.list}>
                {group.programmes.map((p, i) => {
                  const yours = isMine && mine?.programme?.id === p.id;
                  const count = p.courses ? t('school.courses', { count: p.courses }) : t('find.soon');
                  return (
                    <LinkRow
                      key={p.id}
                      divider={i > 0}
                      title={p.name}
                      body={[p.faculty, count].filter(Boolean).join(' · ')}
                      right={yours ? <Ionicons name="checkmark-circle" size={20} color={Colors.success} /> : undefined}
                      label={[p.name, p.faculty, count, yours && t('programme.isMine')]
                        .filter(Boolean)
                        .join(', ')}
                      onPress={() => router.push(programmeHref(id, p.id) as Href)}
                    />
                  );
                })}
              </Card>
            </View>
          ))}
        </View>
      )}

      <View style={{ gap: 2 }}>
        {school.website && (
          <Pressable
            onPress={() => Linking.openURL(school.website!).catch(() => {})}
            accessibilityRole="link"
            style={styles.textButton}>
            <Text variant="small" color={Colors.primaryPressed} style={styles.underline}>
              {t('school.website')}
            </Text>
          </Pressable>
        )}
        {school.updated && (
          <Text variant="small" color={Colors.textMuted}>
            {t('school.source', {
              date: new Date(school.updated).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }),
            })}
          </Text>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.xs },
  list: { padding: 0, overflow: 'hidden' },
  award: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  textButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  underline: { textDecorationLine: 'underline', fontFamily: Fonts.semibold },
});
