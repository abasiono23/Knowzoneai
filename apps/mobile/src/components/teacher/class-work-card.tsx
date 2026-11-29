import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import { classesApi, relativeDue, type ClassWork, type MyClass } from '@/lib/teacher';

import { Mark, Panel, Pill, Row } from './ui';

/**
 * On the student's Home: their class work. Shown only to students who are in a class, so everyone
 * else's Home stays as it is.
 */
export function ClassWorkCard() {
  const { t } = useTranslation('teacher');
  const [data, setData] = useState<{ classes: MyClass[]; work: ClassWork[] } | null>(null);

  useFocusEffect(
    useCallback(() => {
      classesApi
        .mine()
        .then(setData)
        .catch(() => {});
    }, []),
  );

  if (!data?.classes.length) return null;
  const next = data.work[0];
  return (
    <Panel>
      <Row
        first
        mark={<Mark icon="school" color={Colors.reward} />}
        title={t('student.homeTitle', { count: data.work.length })}
        subtitle={
          next
            ? t('student.homeNext', { title: next.title, due: relativeDue(next.dueAt) })
            : t('student.homeNone', { count: data.classes.length })
        }
        end={data.work.length ? <Pill text={String(data.work.length)} color={Colors.reward} /> : undefined}
        onPress={() => router.push('/my-classes')}
      />
    </Panel>
  );
}
