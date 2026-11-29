import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import {
  Bar,
  Column,
  Columns,
  Empty,
  Mark,
  Page,
  Panel,
  pct,
  Pill,
  Row,
  scoreColor,
  Stat,
  StatGrid,
  TextButton,
} from '@/components/teacher/ui';
import { ScreenHeader, SectionHeader, Text } from '@/components/ui';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { formatDate, formatNumber } from '@/i18n';
import { errorText } from '@/i18n/errors';
import { KIND_ICON, teacherApi, type StudentProgress } from '@/lib/teacher';

/** One student's progress in one class: completion, quiz scores over time and the topics to work on. */
export default function StudentProgressScreen() {
  const { t } = useTranslation('teacher');
  const { id, studentId } = useLocalSearchParams<{ id: string; studentId: string }>();
  const [data, setData] = useState<StudentProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    teacherApi
      .student(id, studentId)
      .then(setData)
      .catch((e) => setError(errorText(e, t('loadFailed'))));
  }, [id, studentId, t]);
  useFocusEffect(load);

  if (!data) {
    return (
      <Page>
        <ScreenHeader />
        {error ? (
          <Empty icon="cloud-offline-outline" title={error}>
            <TextButton title={t('retry')} icon="refresh" onPress={load} />
          </Empty>
        ) : (
          <ActivityIndicator color={Colors.primary} />
        )}
      </Page>
    );
  }

  const { student: s, results, topics } = data;
  const quizzes = results.filter((r) => r.score !== null);
  const day = (iso: string) => formatDate(new Date(iso), { day: 'numeric', month: 'short' });

  return (
    <Page>
      <ScreenHeader eyebrow={data.class.name.toUpperCase()} title={s.name} />

      <StatGrid>
        <Stat
          icon="checkmark-done"
          color={Colors.info}
          value={t('progress.doneOf', { done: formatNumber(s.completed), total: formatNumber(s.assigned) })}
          label={t('progress.completed')}
        />
        <Stat icon="trending-up" color={scoreColor(s.avgScore)} value={pct(s.avgScore)} label={t('progress.avgScore')} />
        <Stat
          icon="time"
          color={Colors.reward}
          value={s.lastActiveAt ? day(s.lastActiveAt) : '–'}
          label={t('progress.lastActive')}
        />
      </StatGrid>

      <Columns>
        <Column>
          <View style={styles.section}>
            <SectionHeader title={t('progress.scores')} />
            {quizzes.length === 0 ? (
              <Empty icon="bar-chart-outline" title={t('progress.noScores')} />
            ) : (
              <Panel style={{ padding: 14, gap: Spacing.sm }}>
                <View
                  style={styles.chart}
                  accessible
                  accessibilityLabel={t('progress.scoresA11y', {
                    scores: quizzes.map((q) => `${q.title} ${pct(q.score)}`).join(', '),
                  })}>
                  {quizzes.slice(-10).map((q) => (
                    <View key={q.assignmentId} style={styles.barSlot}>
                      <Text variant="label" color={scoreColor(q.score)} style={{ fontSize: 11, letterSpacing: 0 }}>
                        {pct(q.score)}
                      </Text>
                      <View
                        style={[
                          styles.bar,
                          { height: Math.max(4, (q.score ?? 0) * 96), backgroundColor: scoreColor(q.score) },
                        ]}
                      />
                      <Text
                        variant="small"
                        color={Colors.textMuted}
                        numberOfLines={1}
                        style={{ fontSize: 11, lineHeight: 14 }}>
                        {day(q.submittedAt ?? q.dueAt)}
                      </Text>
                    </View>
                  ))}
                </View>
              </Panel>
            )}
          </View>

          <View style={styles.section}>
            <SectionHeader title={t('progress.weakTopics')} />
            {topics.filter((x) => x.wrong > 0).length === 0 ? (
              <Empty icon="ribbon-outline" title={t('progress.noWeakTopics')} />
            ) : (
              <Panel style={{ padding: 14, gap: Spacing.md }}>
                {topics
                  .filter((x) => x.wrong > 0)
                  .slice(0, 6)
                  .map((x) => {
                    const rate = 1 - x.wrong / x.total;
                    return (
                      <View key={x.topic} style={{ gap: 6 }}>
                        <View style={styles.between}>
                          <Text variant="small" numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.semibold }}>
                            {x.topic}
                          </Text>
                          <Text variant="small" color={Colors.textSecondary}>
                            {t('progress.rightOf', {
                              right: formatNumber(x.total - x.wrong),
                              total: formatNumber(x.total),
                            })}
                          </Text>
                        </View>
                        <Bar value={rate} />
                      </View>
                    );
                  })}
                <TextButton
                  title={t('progress.assignPractice')}
                  icon="add"
                  onPress={() =>
                    router.push({
                      pathname: '/assignment/new',
                      params: { classId: data.class.id, topic: topics[0]!.topic },
                    })
                  }
                />
              </Panel>
            )}
          </View>
        </Column>

        <Column>
          <View style={styles.section}>
            <SectionHeader title={t('progress.work')} />
            {results.length === 0 ? (
              <Empty icon="document-text-outline" title={t('classDetail.noWork')} />
            ) : (
              <Panel>
                {[...results].reverse().map((r, i) => (
                  <Row
                    key={r.assignmentId}
                    first={i === 0}
                    mark={<Mark icon={KIND_ICON[r.kind]} />}
                    title={r.title}
                    subtitle={
                      r.submittedAt
                        ? t(r.late ? 'progress.handedInLate' : 'progress.handedIn', { date: day(r.submittedAt) })
                        : t(r.late ? 'progress.missing' : 'progress.notYet', { date: day(r.dueAt) })
                    }
                    end={
                      r.score !== null ? (
                        <Text variant="bodyStrong" color={scoreColor(r.score)}>
                          {pct(r.score)}
                        </Text>
                      ) : r.submittedAt ? (
                        <Pill text={t('work.done')} color={Colors.success} />
                      ) : r.late ? (
                        <Pill text={t('work.missing')} color={Colors.danger} />
                      ) : undefined
                    }
                    onPress={() => router.push(`/assignment/${r.assignmentId}`)}
                  />
                ))}
              </Panel>
            )}
          </View>
        </Column>
      </Columns>
    </Page>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 140 },
  barSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, maxWidth: 56 },
  bar: { width: '70%', borderTopLeftRadius: 4, borderTopRightRadius: 4, minWidth: 12 },
});
