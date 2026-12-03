import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { StudentWorkRow as WorkRow } from '@/components/teacher/student-work-row';
import { Empty, Mark, Page, Panel, Pill, Row, TextButton } from '@/components/teacher/ui';
import { Button, ScreenHeader, SectionHeader } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { errorText } from '@/i18n/errors';
import { subjectLabel } from '@/lib/personalization';
import { classesApi, type ClassWork, type MyClass } from '@/lib/teacher';

/** A student's classes and the class work still to do. */
export default function MyClassesScreen() {
  const { t } = useTranslation('teacher');
  const [data, setData] = useState<{ classes: MyClass[]; work: ClassWork[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    classesApi
      .mine()
      .then(setData)
      .catch((e) => setError(errorText(e, t('loadFailed'))));
  }, [t]);
  useFocusEffect(load);

  return (
    <Page>
      <ScreenHeader title={t('student.myClasses')} />
      {error && !data ? (
        <Empty icon="cloud-offline-outline" title={error}>
          <TextButton title={t('retry')} icon="refresh" onPress={load} />
        </Empty>
      ) : !data ? (
        <ActivityIndicator color={Colors.primary} />
      ) : data.classes.length === 0 ? (
        <Empty icon="school-outline" title={t('student.noClasses')} body={t('student.noClassesBody')}>
          <TextButton title={t('student.joinAClass')} icon="add" onPress={() => router.push('/join-class')} />
        </Empty>
      ) : (
        <>
          <View style={{ gap: Spacing.sm }}>
            <SectionHeader title={t('student.toDo')} />
            {data.work.length === 0 ? (
              <Empty icon="checkmark-done-outline" title={t('student.allDone')} />
            ) : (
              <Panel>
                {data.work.map((w, i) => (
                  <WorkRow key={w.id} w={w} first={i === 0} showClass />
                ))}
              </Panel>
            )}
          </View>

          <View style={{ gap: Spacing.sm }}>
            <SectionHeader title={t('student.classes')} />
            <Panel>
              {data.classes.map((c, i) => (
                <Row
                  key={c.id}
                  first={i === 0}
                  mark={<Mark icon="people" color={c.color} />}
                  title={c.name}
                  subtitle={`${t('student.classMeta', { subject: subjectLabel(c.subject), teacher: c.teacherName })}${
                    c.teacherVerified === false ? ` · ${t('student.unverifiedTeacher')}` : ''
                  }`}
                  end={c.pending > 0 ? <Pill text={t('student.pending', { count: c.pending })} color={Colors.reward} /> : undefined}
                  onPress={() => router.push(`/my-classes/${c.id}`)}
                />
              ))}
            </Panel>
            <Button
              variant="secondary"
              title={t('student.joinAnother')}
              icon="add"
              onPress={() => router.push('/join-class')}
            />
          </View>
        </>
      )}
    </Page>
  );
}
