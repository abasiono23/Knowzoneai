import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import {
  Avatar,
  Bar,
  Column,
  Columns,
  Empty,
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
import { WorkContentView } from '@/components/teacher/work-content';
import { ActionSheet, Button, IconButton, ScreenHeader, SectionHeader, Text } from '@/components/ui';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { formatNumber } from '@/i18n';
import { errorText } from '@/i18n/errors';
import { goBack } from '@/lib/navigation';
import { relativeDue, teacherApi, type AssignmentReport } from '@/lib/teacher';

const LETTERS = 'ABCDEFGHIJ';

export default function AssignmentReportScreen() {
  const { t } = useTranslation('teacher');
  const { id } = useLocalSearchParams<{ id: string }>();
  const [a, setA] = useState<AssignmentReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    teacherApi
      .assignment(id)
      .then((r) => {
        setA(r.assignment);
        setError(null);
      })
      .catch((e) => setError(errorText(e, t('loadFailed'))));
  }, [id, t]);
  useFocusEffect(load);

  // An AI quiz takes a little while to write: keep checking until it's ready.
  const preparing = a?.status === 'preparing';
  useEffect(() => {
    if (!preparing) return;
    const timer = setInterval(load, 2500);
    return () => clearInterval(timer);
  }, [preparing, load]);

  if (!a) {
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

  const remove = async () => {
    try {
      await teacherApi.deleteAssignment(a.id);
      goBack(`/class/${a.classId}`);
    } catch (e) {
      setNotice(errorText(e, t('actionFailed')));
    }
  };
  const remind = async () => {
    setBusy(true);
    try {
      const r = await teacherApi.remind(a.id);
      setNotice(t('report.reminderBody', { count: r.waiting }));
    } catch (e) {
      setNotice(errorText(e, t('actionFailed')));
    } finally {
      setBusy(false);
    }
  };

  const quiz = a.kind === 'quiz';
  const waiting = a.results.filter((r) => !r.submittedAt).length;

  return (
    <Page>
      <ScreenHeader
        eyebrow={t('report.eyebrow', { className: a.className, due: relativeDue(a.dueAt) }).toUpperCase()}
        title={a.title}
        right={<IconButton icon="ellipsis-horizontal" label={t('classDetail.more')} onPress={() => setMenu(true)} />}
      />

      {a.status === 'preparing' ? (
        <Empty icon="sparkles-outline" title={t('report.preparingTitle')} body={t('report.preparingBody')}>
          <ActivityIndicator color={Colors.primary} />
        </Empty>
      ) : a.status === 'failed' ? (
        <Empty icon="alert-circle-outline" title={t('report.failedTitle')} body={t('report.failedBody')}>
          <TextButton
            title={t('report.tryAgain')}
            icon="refresh"
            onPress={() =>
              router.replace({ pathname: '/assignment/new', params: { classId: a.classId, topic: a.topic } })
            }
          />
          <TextButton title={t('report.delete')} icon="trash-outline" color={Colors.danger} onPress={remove} />
        </Empty>
      ) : (
        <>
          <StatGrid>
            <Stat
              icon="checkmark-done"
              color={Colors.info}
              value={`${formatNumber(a.submitted)}/${formatNumber(a.total)}`}
              label={t(quiz ? 'report.submitted' : 'report.done')}
            />
            {quiz && (
              <>
                <Stat
                  icon="trending-up"
                  color={scoreColor(a.avgScore)}
                  value={pct(a.avgScore)}
                  label={t('report.averageScore')}
                />
                <Stat
                  icon="help-circle"
                  color={Colors.primary}
                  value={formatNumber(a.questionCount)}
                  label={t('report.questions')}
                />
              </>
            )}
          </StatGrid>

          {!!a.instructions && (
            <Panel style={{ padding: 14, gap: 4 }}>
              <Text variant="label" color={Colors.textMuted}>
                {t('report.instructions')}
              </Text>
              <Text style={{ fontSize: 15 }}>{a.instructions}</Text>
            </Panel>
          )}
          {notice && (
            <Text variant="small" color={Colors.textSecondary} accessibilityLiveRegion="polite">
              {notice}
            </Text>
          )}

          <Columns>
            <Column>
              <View style={styles.section}>
                <SectionHeader title={t('report.students')} />
                {a.results.length === 0 ? (
                  <Empty icon="people-outline" title={t('classDetail.noStudents')} />
                ) : (
                  <Panel>
                    {a.results.map((r, i) => (
                      <View key={r.studentId} style={i > 0 && styles.line}>
                        <Row
                          first
                          mark={<Avatar name={r.name} color={r.submittedAt ? scoreColor(r.score ?? 1) : Colors.textMuted} />}
                          title={r.name}
                          subtitle={
                            !r.submittedAt
                              ? t('report.notSubmitted')
                              : quiz
                                ? t('report.rightOf', {
                                    right: formatNumber(r.right),
                                    total: formatNumber(a.questionCount),
                                    count: r.attempts,
                                  })
                                : t('work.done')
                          }
                          end={
                            <>
                              {r.late && <Pill text={t('work.late')} color={Colors.reward} />}
                              {r.score !== null ? (
                                <Text variant="bodyStrong" color={scoreColor(r.score)}>
                                  {pct(r.score)}
                                </Text>
                              ) : r.submittedAt ? (
                                <Ionicons name="checkmark-circle" size={22} color={Colors.success} />
                              ) : null}
                            </>
                          }
                          onPress={() => router.push(`/class/${a.classId}/student/${r.studentId}`)}
                        />
                        {quiz && !!r.submittedAt && (
                          <View style={styles.dots} accessibilityRole="list">
                            {a.questions.map((q, n) => {
                              const picked = r.answers[n];
                              const state = picked == null ? 'skipped' : picked === q.correctIndex ? 'right' : 'wrong';
                              const color =
                                state === 'right' ? Colors.success : state === 'wrong' ? Colors.danger : Colors.textMuted;
                              // A tick, a cross or a dash as well as the colour, and the words for screen readers.
                              return (
                                <View
                                  key={q.id}
                                  accessible
                                  accessibilityLabel={t(`report.answer.${state}`, { n: formatNumber(n + 1) })}
                                  style={[styles.dot, { borderColor: color }, state === 'wrong' && styles.dotWrong]}>
                                  <Text variant="label" color={Colors.text} style={{ fontSize: 11, letterSpacing: 0 }}>
                                    {formatNumber(n + 1)}
                                  </Text>
                                  <Ionicons
                                    name={state === 'right' ? 'checkmark' : state === 'wrong' ? 'close' : 'remove'}
                                    size={13}
                                    color={color}
                                  />
                                </View>
                              );
                            })}
                          </View>
                        )}
                      </View>
                    ))}
                  </Panel>
                )}
                {waiting > 0 && (
                  <Button
                    variant="secondary"
                    icon="notifications-outline"
                    title={t('report.remind', { count: waiting })}
                    onPress={remind}
                    loading={busy}
                  />
                )}
              </View>
            </Column>

            <Column>
              {quiz ? (
                <View style={styles.section}>
                  <SectionHeader title={t('report.breakdown')} />
                  {a.questions.map((q, n) => (
                    <Panel key={q.id} style={{ padding: 14, gap: Spacing.xs }}>
                      <View style={styles.between}>
                        <Pill text={q.topic} />
                        <Text variant="small" color={scoreColor(q.correctRate)} style={{ fontFamily: Fonts.bold }}>
                          {q.correctRate === null ? '–' : t('report.correctRate', { rate: pct(q.correctRate) })}
                        </Text>
                      </View>
                      <Text variant="bodyStrong" style={{ fontSize: 15 }}>
                        {formatNumber(n + 1)}. {q.question}
                      </Text>
                      {q.correctRate !== null && <Bar value={q.correctRate} />}
                      {q.options.map((o, i) => (
                        <View key={i} style={styles.option}>
                          <Ionicons
                            name={i === q.correctIndex ? 'checkmark-circle' : 'ellipse-outline'}
                            size={16}
                            color={i === q.correctIndex ? Colors.success : Colors.borderStrong}
                          />
                          <Text
                            variant="small"
                            style={{ flex: 1, fontFamily: i === q.correctIndex ? Fonts.semibold : Fonts.regular }}>
                            {LETTERS[i]}. {o}
                          </Text>
                          <Text variant="small" color={Colors.textMuted}>
                            {formatNumber(q.picks[i] ?? 0)}
                          </Text>
                        </View>
                      ))}
                    </Panel>
                  ))}
                </View>
              ) : (
                <View style={styles.section}>
                  <SectionHeader title={t(`kinds.${a.kind}`)} />
                  {a.content && <WorkContentView kind={a.kind} content={a.content} />}
                </View>
              )}
            </Column>
          </Columns>
        </>
      )}

      <ActionSheet
        visible={menu}
        title={a.title}
        options={[{ label: t('report.delete'), icon: 'trash-outline', destructive: true, onPress: remove }]}
        onClose={() => setMenu(false)}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  line: { borderTopWidth: 1, borderTopColor: Colors.border },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingHorizontal: 14, paddingBottom: Spacing.sm },
  dot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minWidth: 38,
    height: 24,
    paddingHorizontal: 5,
    borderRadius: 7,
    borderWidth: 1.5,
    backgroundColor: Colors.surface,
  },
  dotWrong: { backgroundColor: Colors.dangerSoft, borderStyle: 'dashed' },
  option: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, minHeight: 28 },
});
