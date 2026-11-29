import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { StudentWorkRow } from '@/components/teacher/student-work-row';
import { Column, Columns, Empty, Page, Panel, TextButton } from '@/components/teacher/ui';
import { ActionSheet, IconButton, ScreenHeader, SectionHeader, Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { errorText } from '@/i18n/errors';
import { goBack } from '@/lib/navigation';
import { subjectLabel } from '@/lib/personalization';
import { classesApi, type MyClassDetail } from '@/lib/teacher';
import { timeAgoMs } from '@/lib/tutor/format';

/** One of the student's classes: the teacher's announcements and the work set for the class. */
export default function MyClassScreen() {
  const { t } = useTranslation('teacher');
  const { id } = useLocalSearchParams<{ id: string }>();
  const [c, setC] = useState<MyClassDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(() => {
    setError(null);
    classesApi
      .detail(id)
      .then((r) => setC(r.class))
      .catch((e) => setError(errorText(e, t('loadFailed'))));
  }, [id, t]);
  useFocusEffect(load);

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

  const leave = async () => {
    try {
      await classesApi.leave(c.id);
      goBack('/my-classes');
    } catch (e) {
      setError(errorText(e, t('actionFailed')));
    }
  };
  const todo = c.work.filter((w) => !w.done);
  const done = c.work.filter((w) => w.done);

  return (
    <Page>
      <ScreenHeader
        eyebrow={t('student.classMeta', { subject: subjectLabel(c.subject), teacher: c.teacherName }).toUpperCase()}
        title={c.name}
        right={<IconButton icon="ellipsis-horizontal" label={t('classDetail.more')} onPress={() => setMenu(true)} />}
      />
      {c.archived && (
        <Panel style={styles.note}>
          <Text variant="small" color={Colors.textSecondary}>
            {t('student.classClosed')}
          </Text>
        </Panel>
      )}
      {error && (
        <Text variant="small" color={Colors.danger}>
          {error}
        </Text>
      )}

      <Columns>
        <Column flex={3}>
          <View style={styles.section}>
            <SectionHeader title={t('student.toDo')} />
            {todo.length === 0 ? (
              <Empty icon="checkmark-done-outline" title={t('student.allDone')} />
            ) : (
              <Panel>
                {todo.map((w, i) => (
                  <StudentWorkRow key={w.id} w={w} first={i === 0} />
                ))}
              </Panel>
            )}
          </View>
          {done.length > 0 && (
            <View style={styles.section}>
              <SectionHeader title={t('student.finished')} />
              <Panel>
                {done.map((w, i) => (
                  <StudentWorkRow key={w.id} w={w} first={i === 0} />
                ))}
              </Panel>
            </View>
          )}
        </Column>

        <Column flex={2}>
          <View style={styles.section}>
            <SectionHeader title={t('student.announcements')} />
            {c.announcements.length === 0 ? (
              <Empty icon="megaphone-outline" title={t('student.noAnnouncements')} />
            ) : (
              <Panel>
                {c.announcements.map((n, i) => (
                  <View key={n.id} style={[styles.note, i > 0 && styles.line]}>
                    <Text style={{ fontSize: 15 }}>{n.body}</Text>
                    <Text variant="small" color={Colors.textMuted} style={{ fontSize: 12 }}>
                      {t('student.announcedBy', {
                        teacher: c.teacherName,
                        when: timeAgoMs(new Date(n.createdAt).getTime()),
                      })}
                    </Text>
                  </View>
                ))}
              </Panel>
            )}
          </View>
        </Column>
      </Columns>

      <ActionSheet
        visible={menu}
        title={c.name}
        options={[
          { label: t('student.leave'), icon: 'exit-outline', destructive: true, onPress: () => setConfirm(true) },
        ]}
        onClose={() => setMenu(false)}
      />
      <ActionSheet
        visible={confirm}
        title={t('student.leaveConfirm')}
        options={[{ label: t('student.leave'), icon: 'exit-outline', destructive: true, onPress: leave }]}
        onClose={() => setConfirm(false)}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.sm },
  note: { padding: 14, gap: 4 },
  line: { borderTopWidth: 1, borderTopColor: Colors.border },
});
