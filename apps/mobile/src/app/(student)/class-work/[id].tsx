import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Empty, Page, Panel, pct, Pill, scoreColor, TextButton } from '@/components/teacher/ui';
import { WorkContentView } from '@/components/teacher/work-content';
import { Button, ScreenHeader, Text } from '@/components/ui';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { formatNumber } from '@/i18n';
import { errorText } from '@/i18n/errors';
import { classesApi, relativeDue, type WorkDetail } from '@/lib/teacher';

const LETTERS = 'ABCDEFGHIJ';

/**
 * A piece of class work, for the student: a quiz to answer and hand in (marked at once), or
 * reading, a video or a Kora lesson to open and mark as done.
 */
export default function ClassWorkScreen() {
  const { t } = useTranslation('teacher');
  const { id } = useLocalSearchParams<{ id: string }>();
  const [w, setW] = useState<WorkDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  /** Answering (a first go, or a retry) rather than looking at the result. */
  const [answering, setAnswering] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    classesApi
      .work(id)
      .then((r) => {
        setW(r.assignment);
        setError(null);
        setAnswering((cur) => cur || (r.assignment.kind === 'quiz' && !r.assignment.submission));
        setAnswers((cur) => (cur.length ? cur : r.assignment.questions.map(() => null)));
      })
      .catch((e) => setError(errorText(e, t('loadFailed'))));
  }, [id, t]);
  useFocusEffect(load);

  if (!w) {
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

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await classesApi.submit(w.id, w.kind === 'quiz' ? answers : []);
      setW(r.assignment);
      setAnswering(false);
      setAnswers(r.assignment.questions.map(() => null));
    } catch (e) {
      setError(errorText(e, t('actionFailed')));
    } finally {
      setBusy(false);
    }
  };

  const quiz = w.kind === 'quiz';
  const sub = w.submission;
  const answered = answers.filter((a) => a !== null).length;
  const shown = answering ? answers : (sub?.answers ?? []);
  const reviewing = !answering && w.questions.some((q) => q.correctIndex !== undefined);

  return (
    <Page>
      <ScreenHeader eyebrow={`${w.className} · ${relativeDue(w.dueAt)}`.toUpperCase()} title={w.title} />

      {!!w.instructions && (
        <Panel style={styles.pad}>
          <Text variant="label" color={Colors.textMuted}>
            {t('student.fromTeacher')}
          </Text>
          <Text>{w.instructions}</Text>
        </Panel>
      )}

      {quiz && sub && !answering && (
        <Panel style={[styles.pad, styles.result]}>
          <Text variant="display" color={scoreColor(sub.total ? sub.score / sub.total : null)}>
            {pct(sub.total ? sub.score / sub.total : null)}
          </Text>
          <Text variant="bodyStrong">
            {t('student.scoreLine', { score: formatNumber(sub.score), total: formatNumber(sub.total) })}
          </Text>
          <Text variant="small" color={Colors.textSecondary} center>
            {reviewing ? t('student.reviewBelow') : t('student.answersLater')}
          </Text>
          {w.allowRetries && !w.closed && (
            <TextButton title={t('student.tryAgain')} icon="refresh" onPress={() => setAnswering(true)} />
          )}
        </Panel>
      )}

      {!quiz && w.content && <WorkContentView kind={w.kind} content={w.content} />}

      {quiz &&
        w.questions.map((q, n) => {
          const picked = shown[n] ?? null;
          return (
            <Panel key={q.id} style={styles.pad}>
              <Pill text={t('student.questionOf', { n: formatNumber(n + 1), total: formatNumber(w.questions.length) })} />
              {!!q.passage && (
                <Text variant="small" color={Colors.textSecondary}>
                  {q.passage}
                </Text>
              )}
              <Text variant="bodyStrong">{q.question}</Text>
              <View accessibilityRole="radiogroup" style={{ gap: Spacing.xs }}>
                {q.options.map((o, i) => {
                  const on = picked === i;
                  const right = reviewing && q.correctIndex === i;
                  const wrong = reviewing && on && q.correctIndex !== i;
                  return (
                    <Pressable
                      key={i}
                      disabled={!answering}
                      onPress={() => setAnswers((cur) => cur.map((a, k) => (k === n ? i : a)))}
                      accessibilityRole="radio"
                      accessibilityLabel={`${LETTERS[i]}. ${o}`}
                      accessibilityState={{ checked: on, disabled: !answering }}
                      style={[
                        styles.option,
                        on && styles.optionOn,
                        right && styles.optionRight,
                        wrong && styles.optionWrong,
                      ]}>
                      <Text variant="bodyStrong" color={on ? Colors.primary : Colors.textMuted} style={{ width: 20 }}>
                        {LETTERS[i]}
                      </Text>
                      <Text style={{ flex: 1, fontSize: 15 }}>{o}</Text>
                      {right && <Ionicons name="checkmark-circle" size={20} color={Colors.success} />}
                      {wrong && <Ionicons name="close-circle" size={20} color={Colors.danger} />}
                    </Pressable>
                  );
                })}
              </View>
              {reviewing && !!q.explanation && (
                <Text variant="small" color={Colors.textSecondary}>
                  {q.explanation}
                </Text>
              )}
            </Panel>
          );
        })}

      {error && (
        <Text variant="small" color={Colors.danger} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}

      {w.closed ? (
        <Text variant="small" color={Colors.textMuted} center>
          {t('student.classClosed')}
        </Text>
      ) : quiz ? (
        answering && (
          <View style={{ gap: Spacing.xs }}>
            <Text variant="small" color={Colors.textSecondary} center>
              {t('student.answered', { done: formatNumber(answered), total: formatNumber(w.questions.length) })}
            </Text>
            <Button
              title={t('student.handIn')}
              icon="paper-plane"
              onPress={submit}
              loading={busy}
              disabled={answered === 0}
            />
          </View>
        )
      ) : sub ? (
        <View style={styles.doneLine}>
          <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
          <Text variant="bodyStrong" color={Colors.success} style={{ fontFamily: Fonts.bold }}>
            {t('student.markedDone')}
          </Text>
        </View>
      ) : (
        <Button title={t('student.markDone')} icon="checkmark" onPress={submit} loading={busy} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 14, gap: Spacing.xs },
  result: { alignItems: 'center' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 48,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  optionOn: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  optionRight: { borderColor: Colors.success, backgroundColor: Colors.successSoft },
  optionWrong: { borderColor: Colors.danger, backgroundColor: Colors.dangerSoft },
  doneLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xs, minHeight: 44 },
});
