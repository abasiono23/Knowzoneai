import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { KoraLessonCard } from '@/components/kora/lesson-card';
import { KoraLessonRow } from '@/components/kora/lesson-row';
import { Card, Screen, ScreenHeader, SectionHeader, Text } from '@/components/ui';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { FACULTIES, useBooksProfile } from '@/lib/books';
import { useKoraLessons, useWatchedLessons, type KoraLessonCard as Lesson } from '@/lib/kora/lessons';
import { examNames, listOf, regionOf } from '@/lib/region';
import { useSession } from '@/lib/session';
import { skillsApi } from '@/lib/skills';

/**
 * Lessons with Kora: three-minute lessons taught by Kora, for the student's region. Lessons for the
 * exams their country sits come first; then Future skills (coding, UI/UX design, cybersecurity, AI
 * prompting, data science), subject by subject; then study skills; then an introduction to every
 * university course, one faculty at a time. All but the exam lessons are for everyone.
 */
export default function KoraLessonsScreen() {
  const [attempt, setAttempt] = useState(0);
  return <Lessons key={attempt} onRetry={() => setAttempt((n) => n + 1)} />;
}

function Lessons({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('videos');
  const { t: th } = useTranslation('home');
  const { user } = useSession();
  const region = regionOf(user);
  const lessons = useKoraLessons(region);
  const watched = useWatchedLessons();
  const exams = listOf(examNames(region));
  // The subjects' names in the app's language come from the server; until they arrive (or without them) a lesson's own subject is used.
  const [skillNames, setSkillNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    skillsApi
      .list()
      .then((r) => live && setSkillNames(Object.fromEntries(r.skills.map((s) => [s.id, s.name]))))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const grid = (items: Lesson[]) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
      {items.map((l) => (
        <KoraLessonCard key={l.id} lesson={l} watched={watched.has(l.id)} style={{ flexBasis: 200, flexGrow: 1, maxWidth: 352 }} />
      ))}
    </View>
  );
  const all = lessons ?? [];
  const forExams = all.filter((l) => l.group === 'exam');
  const future = all.filter((l) => !!l.skill);
  const skills = [...new Set(future.map((l) => l.skill!))];
  const study = all.filter((l) => l.group === 'skills');
  const courses = all.filter((l) => !!l.course);
  return (
    <Screen withTabBar={false}>
      <ScreenHeader title={t('kora.title')} />
      <Text color={Colors.textSecondary} style={{ marginTop: -Spacing.sm }}>
        {t('kora.subtitle')}
      </Text>
      {!lessons ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
      ) : !lessons.length ? (
        <Card style={{ gap: Spacing.sm, alignItems: 'center' }}>
          <Ionicons name="cloud-offline-outline" size={28} color={Colors.textMuted} />
          <Text center color={Colors.textSecondary}>
            {t('kora.listFailed')}
          </Text>
          <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={8}>
            <Text color={Colors.primary} variant="bodyStrong">
              {t('watch.retry')}
            </Text>
          </Pressable>
        </Card>
      ) : (
        <>
          {forExams.length > 0 && (
            <View style={{ gap: Spacing.sm }}>
              <SectionHeader title={t('kora.groups.exam', { exams })} />
              {grid(forExams)}
            </View>
          )}
          {future.length > 0 && (
            <View style={{ gap: Spacing.sm }}>
              <SectionHeader title={th('explore.collections.future.title')} />
              {skills.map((skill) => {
                const items = future.filter((l) => l.skill === skill);
                return (
                  <View key={skill} style={{ gap: Spacing.xs }}>
                    <Text variant="label" color={Colors.textSecondary}>
                      {(skillNames[skill] ?? items[0].subject).toUpperCase()}
                    </Text>
                    {grid(items)}
                  </View>
                );
              })}
            </View>
          )}
          {study.length > 0 && (
            <View style={{ gap: Spacing.sm }}>
              <SectionHeader title={t('kora.groups.skills')} />
              {grid(study)}
            </View>
          )}
          {courses.length > 0 && <UniversityCourses lessons={courses} />}
        </>
      )}
    </Screen>
  );
}

/** The most rows a search shows at once. */
const MOST = 30;

/**
 * The university course lessons, one for every course: far too many to lay out at once. One faculty's
 * are shown at a time (the student's own first, where they have told the app their course), chosen
 * from a row of faculty names; typing in the search field looks through all of them instead.
 */
function UniversityCourses({ lessons }: { lessons: Lesson[] }) {
  const { t } = useTranslation('videos');
  const { t: tBooks } = useTranslation('books');
  const tb = tBooks as unknown as (key: string) => string;
  const { profile } = useBooksProfile();
  const mine = profile && 'course' in profile ? profile.course : undefined;
  const faculties = useMemo(
    () =>
      FACULTIES.map((f) => ({ id: f.id, courses: [...f.courses, ...(f.mastersOnly ?? [])] })).filter((f) =>
        lessons.some((l) => f.courses.includes(l.course!)),
      ),
    [lessons],
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const faculty = faculties.find((f) => f.id === chosen) ?? faculties.find((f) => !!mine && f.courses.includes(mine)) ?? faculties[0];
  const name = (l: Lesson) => tb(`courses.${l.course}`);
  const q = query.trim().toLowerCase();
  const shown = (
    q
      ? lessons.filter((l) => name(l).toLowerCase().includes(q) || l.subject.toLowerCase().includes(q))
      : lessons.filter((l) => faculty?.courses.includes(l.course!))
  )
    // The student's own course leads its faculty.
    .sort((a, b) => Number(b.course === mine) - Number(a.course === mine) || name(a).localeCompare(name(b)))
    .slice(0, MOST);
  return (
    <View style={{ gap: Spacing.sm }}>
      <SectionHeader title={t('kora.groups.courses')} />
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={Colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('kora.searchCourses')}
          placeholderTextColor={Colors.textMuted}
          returnKeyType="search"
          maxLength={60}
          accessibilityLabel={t('kora.searchCourses')}
          style={styles.input}
        />
        {!!query && (
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel={t('watch.clear')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
          </Pressable>
        )}
      </View>
      {!q && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.xs }}>
          {faculties.map((f) => {
            const on = f.id === faculty?.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setChosen(f.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.chip, on && styles.chipOn]}>
                <Text variant="small" style={{ fontFamily: Fonts.semibold }} color={on ? '#fff' : Colors.text}>
                  {tb(`faculties.${f.id}`)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {shown.length ? (
        <View style={{ gap: Spacing.sm }}>
          {shown.map((l) => (
            <KoraLessonRow key={l.id} lesson={l} title={name(l)} />
          ))}
        </View>
      ) : (
        <Text variant="small" color={Colors.textSecondary}>
          {t('kora.noCourse', { q: query.trim() })}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  input: { flex: 1, paddingVertical: 10, fontFamily: Fonts.regular, fontSize: 15, color: Colors.text },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.pill, backgroundColor: Colors.surfaceRaised },
  chipOn: { backgroundColor: Colors.primary },
});
