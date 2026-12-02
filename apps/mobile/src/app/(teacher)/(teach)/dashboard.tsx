import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ClassCard } from '@/components/teacher/class-card';
import { LEARN_LINKS } from '@/components/teacher/learn-links';
import {
  Column,
  Columns,
  Empty,
  Mark,
  Page,
  Panel,
  pct,
  Row,
  Stat,
  StatGrid,
  TextButton,
} from '@/components/teacher/ui';
import { Button, SectionHeader, Text } from '@/components/ui';
import { Colors, Palette, Spacing } from '@/constants/theme';
import { formatNumber } from '@/i18n';
import { errorText } from '@/i18n/errors';
import { showUpgrade, useAccess } from '@/lib/billing/use-access';
import { request, type ServerNotification } from '@/lib/api';
import { USE_MOCKS } from '@/lib/config';
import { fromServer, notificationText } from '@/lib/notifications';
import { useSession } from '@/lib/session';
import { KIND_ICON, relativeDue, teacherApi, type TeacherOverview } from '@/lib/teacher';

export default function TeacherDashboard() {
  const { t } = useTranslation('teacher');
  const { t: th } = useTranslation('home');
  const { user } = useSession();
  const [news, setNews] = useState<ServerNotification[]>([]);
  const [data, setData] = useState<TeacherOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { maxClasses } = useAccess();

  const load = useCallback(() => {
    setError(null);
    teacherApi
      .overview()
      .then(setData)
      .catch((e) => setError(errorText(e, t('loadFailed'))));
    // What happened in the teacher's classes lately (a student joined…). The demo has no inbox.
    if (!USE_MOCKS)
      request<{ items: ServerNotification[] }>('/me/notifications?limit=20')
        .then((r) => setNews(r.items.filter((n) => n.type === 'class').slice(0, 4)))
        .catch(() => {});
  }, [t]);
  useFocusEffect(load);

  return (
    <Page tabs>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text variant="small" color={Colors.textSecondary}>
            {t('dashboard.welcome')}
          </Text>
          <Text variant="display" numberOfLines={1} style={{ fontSize: 28, lineHeight: 34 }}>
            {user?.name ?? t('dashboard.fallbackName')}
          </Text>
        </View>
      </View>

      {error && !data ? (
        <Empty icon="cloud-offline-outline" title={error}>
          <TextButton title={t('retry')} icon="refresh" onPress={load} />
        </Empty>
      ) : !data ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
      ) : (
        <>
          <StatGrid>
            <Stat
              icon="people"
              color={Palette.purple500}
              value={formatNumber(data.totals.students)}
              label={t('dashboard.stats.students')}
            />
            <Stat
              icon="document-text"
              color={Colors.info}
              value={formatNumber(data.totals.activeAssignments)}
              label={t('dashboard.stats.activeTasks')}
            />
            <Stat
              icon="trending-up"
              color={Colors.success}
              value={pct(data.totals.avgScore)}
              label={t('dashboard.stats.avgScore')}
            />
            <Stat
              icon="checkmark-done"
              color={Colors.reward}
              value={formatNumber(data.totals.submissionsThisWeek)}
              label={t('dashboard.stats.submissions')}
            />
          </StatGrid>

          <View style={styles.actions}>
            <Button
              title={t('dashboard.actions.newAssignment')}
              icon="add"
              onPress={() => router.push('/assignment/new')}
              style={styles.action}
            />
            <Button
              variant="secondary"
              title={t('dashboard.actions.createClass')}
              icon="people"
              onPress={() =>
                maxClasses !== null && data.classes.length >= maxClasses
                  ? showUpgrade('classes')
                  : router.push('/class/new')
              }
              style={styles.action}
            />
          </View>

          <View style={styles.section}>
            <SectionHeader
              title={t('dashboard.library')}
              action={t('actions.seeAll', { ns: 'common' })}
              onAction={() => router.navigate('/materials')}
            />
            <View style={styles.quick}>
              {LEARN_LINKS.filter((l) => l.quick).map((l) => (
                <Pressable
                  key={l.id}
                  onPress={() => router.push(l.href as Href)}
                  accessibilityRole="link"
                  accessibilityLabel={t(`materials.libraryItems.${l.id}.title`)}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.quickItem,
                    (pressed || hovered) && { borderColor: Colors.borderStrong },
                  ]}>
                  <View style={[styles.quickIcon, { backgroundColor: `${l.color}1F` }]}>
                    <Ionicons name={l.icon} size={20} color={l.color} />
                  </View>
                  <Text variant="small" center numberOfLines={2} style={styles.quickText}>
                    {t(`materials.libraryItems.${l.id}.title`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Columns>
            <Column flex={3}>
              <View style={styles.section}>
                <SectionHeader
                  title={t('dashboard.yourClasses')}
                  action={t('actions.seeAll', { ns: 'common' })}
                  onAction={() => router.navigate('/classes')}
                />
                {data.classes.length === 0 ? (
                  <Empty icon="people-outline" title={t('classes.empty')}>
                    <TextButton title={t('classes.create')} icon="add" onPress={() => router.push('/class/new')} />
                  </Empty>
                ) : (
                  <View style={styles.grid}>
                    {data.classes.map((c) => (
                      <ClassCard key={c.id} c={c} />
                    ))}
                  </View>
                )}
              </View>
            </Column>

            <Column flex={2}>
              {data.needsAttention.length > 0 && (
                <View style={styles.section}>
                  <SectionHeader title={t('dashboard.needsAttention')} />
                  <Panel>
                    {data.needsAttention.map((n, i) => (
                      <Row
                        key={n.classId + n.topic}
                        first={i === 0}
                        mark={<Mark icon="alert-circle" color={Colors.danger} />}
                        title={t('dashboard.struggling', { count: n.studentsStruggling, topic: n.topic })}
                        subtitle={t('dashboard.strugglingHint', { className: n.className })}
                        onPress={() => router.push(`/class/${n.classId}`)}
                      />
                    ))}
                  </Panel>
                </View>
              )}

              {news.length > 0 && (
                <View style={styles.section}>
                  <SectionHeader title={t('dashboard.latest')} />
                  <Panel>
                    {news.map((n, i) => {
                      const text = notificationText(fromServer(n), th);
                      return (
                        <Row
                          key={n.id}
                          first={i === 0}
                          mark={<Mark icon="notifications" color={Colors.reward} />}
                          title={text.title}
                          subtitle={text.body}
                          onPress={n.href ? () => router.push(n.href as Href) : undefined}
                        />
                      );
                    })}
                  </Panel>
                </View>
              )}

              <View style={styles.section}>
                <SectionHeader title={t('dashboard.upcoming')} />
                {data.upcoming.length === 0 ? (
                  <Empty icon="calendar-outline" title={t('dashboard.noUpcoming')} />
                ) : (
                  <Panel>
                    {data.upcoming.slice(0, 6).map((a, i) => (
                      <Row
                        key={a.id}
                        first={i === 0}
                        mark={<Mark icon={KIND_ICON[a.kind]} />}
                        title={a.title}
                        subtitle={t('dashboard.deadlineMeta', { className: a.className, due: relativeDue(a.dueAt) })}
                        end={
                          <Text variant="small" color={Colors.textSecondary}>
                            {t('dashboard.submittedCount', {
                              submitted: formatNumber(a.submitted),
                              total: formatNumber(a.total),
                            })}
                          </Text>
                        }
                        onPress={() => router.push(`/assignment/${a.id}`)}
                      />
                    ))}
                  </Panel>
                )}
              </View>
            </Column>
          </Columns>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  action: { flexGrow: 1, flexBasis: 200 },
  section: { gap: Spacing.sm },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  quickItem: {
    flexGrow: 1,
    flexBasis: 100,
    alignItems: 'center',
    gap: 6,
    minHeight: 88,
    paddingVertical: Spacing.sm,
    paddingHorizontal: 6,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quickIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  quickText: { fontFamily: 'Manrope_600SemiBold', fontSize: 13, lineHeight: 17 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
