import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { JoinCard } from '@/components/teacher/join-card';
import {
  Avatar,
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
  Segment,
  Stat,
  StatGrid,
  TextArea,
  TextButton,
} from '@/components/teacher/ui';
import { ActionSheet, Button, IconButton, ScreenHeader, SectionHeader, Text, type SheetOption } from '@/components/ui';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { formatNumber } from '@/i18n';
import { errorText } from '@/i18n/errors';
import { upgradeIfRefused } from '@/lib/billing/use-access';
import { subjectLabel } from '@/lib/personalization';
import {
  KIND_ICON,
  isPast,
  relativeDue,
  saveCsv,
  teacherApi,
  type Assignment,
  type ClassDetail,
  type Student,
} from '@/lib/teacher';
import { timeAgoMs } from '@/lib/tutor/format';

const TABS = ['overview', 'students', 'work', 'announcements'] as const;
type Tab = (typeof TABS)[number];

export default function ClassDetailScreen() {
  const { t } = useTranslation('teacher');
  const { id } = useLocalSearchParams<{ id: string }>();
  const [c, setC] = useState<ClassDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState<{ title: string; option: SheetOption } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [posting, setPosting] = useState(false);

  const load = useCallback(() => {
    teacherApi
      .classDetail(id)
      .then((r) => {
        setC(r.class);
        setError(null);
      })
      .catch((e) => setError(errorText(e, t('loadFailed'))));
  }, [id, t]);
  useFocusEffect(load);

  /** Runs a change, shows what went wrong if it fails, and reloads the class. */
  const run = async (action: () => Promise<unknown>, done?: string) => {
    setNotice(null);
    try {
      await action();
      if (done) setNotice(done);
      load();
    } catch (e) {
      // Bringing a class back when the Free plan's one active class is taken: the upgrade screen.
      if (upgradeIfRefused(e)) return;
      setNotice(errorText(e, t('actionFailed')));
    }
  };

  if (!c) {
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

  const assign = (topic?: string) =>
    router.push({ pathname: '/assignment/new', params: { classId: c.id, ...(topic ? { topic } : {}) } });
  const exportCsv = () =>
    run(async () => {
      const file = await teacherApi.exportCsv(c.id);
      await saveCsv(file.filename, file.csv);
    }, t('classDetail.exported'));
  const post = async () => {
    setPosting(true);
    await run(async () => {
      await teacherApi.announce(c.id, message.trim());
      setMessage('');
    }, t('announcements.posted'));
    setPosting(false);
  };

  const options: SheetOption[] = [
    { label: t('classDetail.exportCsv'), icon: 'download-outline', onPress: exportCsv },
    {
      label: t('classDetail.newCode'),
      icon: 'refresh-outline',
      onPress: () =>
        setConfirm({
          title: t('classDetail.newCodeConfirm'),
          option: {
            label: t('classDetail.newCode'),
            icon: 'refresh-outline',
            onPress: () => run(() => teacherApi.newCode(c.id), t('classDetail.newCodeDone')),
          },
        }),
    },
    c.archived
      ? {
          label: t('classDetail.unarchive'),
          icon: 'arrow-undo-outline',
          onPress: () => run(() => teacherApi.updateClass(c.id, { archived: false })),
        }
      : {
          label: t('classDetail.archive'),
          icon: 'archive-outline',
          destructive: true,
          onPress: () =>
            setConfirm({
              title: t('classDetail.archiveConfirm'),
              option: {
                label: t('classDetail.archive'),
                icon: 'archive-outline',
                destructive: true,
                onPress: () => run(() => teacherApi.updateClass(c.id, { archived: true }), t('classDetail.archived')),
              },
            }),
        },
  ];

  const ready = c.assignments.filter((a) => a.status === 'ready');
  const done = ready.reduce((n, a) => n + a.submitted, 0);
  const possible = ready.length * c.studentCount;

  return (
    <Page>
      <ScreenHeader
        eyebrow={subjectLabel(c.subject).toUpperCase()}
        title={c.name}
        right={<IconButton icon="ellipsis-horizontal" label={t('classDetail.more')} onPress={() => setMenu(true)} />}
      />

      {c.archived && (
        <Panel style={styles.banner}>
          <Text variant="small" color={Colors.textSecondary} style={{ flex: 1 }}>
            {t('classDetail.archivedNote')}
          </Text>
          <TextButton title={t('classDetail.unarchive')} onPress={options[2]!.onPress} />
        </Panel>
      )}
      {notice && (
        <Text variant="small" color={Colors.textSecondary} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      )}

      <Segment
        value={tab}
        onChange={setTab}
        options={TABS.map((k) => ({ id: k, label: t(`classDetail.tabs.${k}`) }))}
      />

      {tab === 'overview' && (
        <>
          <StatGrid>
            <Stat
              icon="people"
              value={formatNumber(c.studentCount)}
              label={t('classDetail.heroStudents', { count: c.studentCount })}
            />
            <Stat icon="trending-up" color={Colors.success} value={pct(c.avgScore)} label={t('classDetail.avgScore')} />
            <Stat
              icon="checkmark-done"
              color={Colors.info}
              value={pct(possible ? done / possible : null)}
              label={t('classDetail.completion')}
            />
            <Stat
              icon="document-text"
              color={Colors.reward}
              value={formatNumber(c.activeAssignments)}
              label={t('classDetail.heroActive', { count: c.activeAssignments })}
            />
          </StatGrid>

          <Columns>
            <Column>
              {!c.archived && (
                <View style={styles.section}>
                  <SectionHeader title={t('join.title')} />
                  <JoinCard name={c.name} code={c.joinCode} />
                </View>
              )}
              <View style={styles.section}>
                <SectionHeader title={t('classDetail.recentWork')} action={t('classDetail.exportCsv')} onAction={exportCsv} />
                {ready.length === 0 ? (
                  <Empty icon="document-text-outline" title={t('classDetail.noWork')}>
                    {!c.archived && <TextButton title={t('classDetail.newAssignment')} icon="add" onPress={() => assign()} />}
                  </Empty>
                ) : (
                  <Panel>
                    {ready.slice(0, 5).map((a, i) => (
                      <WorkRow key={a.id} a={a} first={i === 0} />
                    ))}
                  </Panel>
                )}
              </View>
            </Column>
            <Column>
              <View style={styles.section}>
                <SectionHeader title={t('classDetail.topics')} />
                {c.topics.length === 0 ? (
                  <Empty icon="analytics-outline" title={t('classDetail.noTopics')} body={t('classDetail.noTopicsBody')} />
                ) : (
                  <Panel style={{ padding: 14, gap: Spacing.md }}>
                    {c.topics.slice(0, 8).map((m) => {
                      const rate = m.right / m.total;
                      return (
                        <View key={m.topic} style={{ gap: 6 }}>
                          <View style={styles.between}>
                            <Text variant="small" style={{ flex: 1, fontFamily: Fonts.semibold }} numberOfLines={1}>
                              {m.topic}
                            </Text>
                            <Text variant="small" color={scoreColor(rate)} style={{ fontFamily: Fonts.bold }}>
                              {pct(rate)}
                            </Text>
                          </View>
                          <Bar value={rate} />
                          {rate < 0.6 && m.studentsStruggling > 0 && !c.archived && (
                            <View style={styles.between}>
                              <Text variant="small" color={Colors.textSecondary} style={{ flex: 1, fontSize: 13 }}>
                                {t('classDetail.struggling', { count: m.studentsStruggling })}
                              </Text>
                              <TextButton title={t('classDetail.assignPractice')} onPress={() => assign(m.topic)} />
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </Panel>
                )}
              </View>
            </Column>
          </Columns>
        </>
      )}

      {tab === 'students' &&
        (c.students.length === 0 ? (
          <Empty icon="people-outline" title={t('classDetail.noStudents')} body={t('classDetail.noStudentsHint', { code: c.joinCode })} />
        ) : (
          <Panel>
            {[...c.students]
              .sort((a, b) => (a.avgScore ?? 2) - (b.avgScore ?? 2))
              .map((s, i) => (
                <StudentRow
                  key={s.id}
                  s={s}
                  first={i === 0}
                  onOpen={() => router.push(`/class/${c.id}/student/${s.id}`)}
                  onRemove={() =>
                    setConfirm({
                      title: t('classDetail.removeConfirm', { name: s.name }),
                      option: {
                        label: t('classDetail.remove'),
                        icon: 'person-remove-outline',
                        destructive: true,
                        onPress: () =>
                          run(() => teacherApi.removeStudent(c.id, s.id), t('classDetail.removed', { name: s.name })),
                      },
                    })
                  }
                />
              ))}
          </Panel>
        ))}

      {tab === 'work' && (
        <View style={styles.section}>
          {!c.archived && <Button title={t('classDetail.newAssignment')} icon="add" onPress={() => assign()} />}
          {c.assignments.length === 0 ? (
            <Empty icon="document-text-outline" title={t('classDetail.noWork')} body={t('classDetail.noWorkBody')} />
          ) : (
            <Panel>
              {c.assignments.map((a, i) => (
                <WorkRow key={a.id} a={a} first={i === 0} />
              ))}
            </Panel>
          )}
        </View>
      )}

      {tab === 'announcements' && (
        <Columns>
          {!c.archived && (
            <Column>
              <View style={styles.section}>
                <TextArea
                  label={t('announcements.label')}
                  placeholder={t('announcements.placeholder')}
                  value={message}
                  onChangeText={setMessage}
                  maxLength={1000}
                />
                <Button
                  title={t('announcements.post')}
                  icon="megaphone-outline"
                  onPress={post}
                  loading={posting}
                  disabled={!message.trim()}
                />
                <Text variant="small" color={Colors.textMuted}>
                  {t('announcements.hint')}
                </Text>
              </View>
            </Column>
          )}
          <Column>
            {c.announcements.length === 0 ? (
              <Empty icon="megaphone-outline" title={t('announcements.empty')} />
            ) : (
              <Panel>
                {c.announcements.map((n, i) => (
                  <View key={n.id} style={[styles.announcement, i > 0 && styles.line]}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={{ fontSize: 15 }}>{n.body}</Text>
                      <Text variant="small" color={Colors.textMuted} style={{ fontSize: 12 }}>
                        {timeAgoMs(new Date(n.createdAt).getTime())}
                      </Text>
                    </View>
                    <IconButton
                      icon="trash-outline"
                      label={t('announcements.delete')}
                      onPress={() =>
                        setConfirm({
                          title: t('announcements.deleteConfirm'),
                          option: {
                            label: t('announcements.delete'),
                            icon: 'trash-outline',
                            destructive: true,
                            onPress: () => run(() => teacherApi.deleteAnnouncement(n.id)),
                          },
                        })
                      }
                    />
                  </View>
                ))}
              </Panel>
            )}
          </Column>
        </Columns>
      )}

      <ActionSheet visible={menu} title={c.name} options={options} onClose={() => setMenu(false)} />
      <ActionSheet
        visible={!!confirm}
        title={confirm?.title}
        options={confirm ? [confirm.option] : []}
        onClose={() => setConfirm(null)}
      />
    </Page>
  );
}

function WorkRow({ a, first }: { a: Assignment; first: boolean }) {
  const { t } = useTranslation('teacher');
  const status =
    a.status === 'preparing'
      ? t('work.preparing')
      : a.status === 'failed'
        ? t('work.failed')
        : a.avgScore !== null
          ? t('classDetail.submittedWithAverage', {
              submitted: formatNumber(a.submitted),
              total: formatNumber(a.total),
              average: pct(a.avgScore),
            })
          : t('classDetail.submitted', { submitted: formatNumber(a.submitted), total: formatNumber(a.total) });
  return (
    <Row
      first={first}
      mark={<Mark icon={KIND_ICON[a.kind]} color={a.status === 'failed' ? Colors.danger : Colors.primary} />}
      title={a.title}
      subtitle={`${t(`kinds.${a.kind}`)} · ${status}`}
      end={<Pill text={relativeDue(a.dueAt)} color={isPast(a.dueAt) ? Colors.textMuted : Colors.reward} />}
      onPress={() => router.push(`/assignment/${a.id}`)}
    />
  );
}

function StudentRow({
  s,
  first,
  onOpen,
  onRemove,
}: {
  s: Student;
  first: boolean;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation('teacher');
  const meta = [
    t('classDetail.doneOf', { done: formatNumber(s.completed), total: formatNumber(s.assigned) }),
    s.lastActiveAt ? timeAgoMs(new Date(s.lastActiveAt).getTime()) : t('classDetail.notStarted'),
    ...(s.weakTopics.length ? [t('classDetail.needsHelp', { topic: s.weakTopics[0] })] : []),
  ].join(' · ');
  return (
    <Row
      first={first}
      mark={<Avatar name={s.name} color={scoreColor(s.avgScore)} />}
      title={s.name}
      subtitle={meta}
      chevron={false}
      onPress={onOpen}
      label={t('classDetail.studentA11y', { name: s.name, score: pct(s.avgScore) })}
      end={
        <Text variant="bodyStrong" color={scoreColor(s.avgScore)}>
          {pct(s.avgScore)}
        </Text>
      }
      after={
        <IconButton icon="person-remove-outline" label={t('classDetail.removeA11y', { name: s.name })} onPress={onRemove} />
      }
    />
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  banner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: 14, backgroundColor: Colors.surfaceRaised },
  announcement: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, padding: 14 },
  line: { borderTopWidth: 1, borderTopColor: Colors.border },
});
