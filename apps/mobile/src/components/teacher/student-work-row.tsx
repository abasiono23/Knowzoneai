import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import { isPast, KIND_ICON, relativeDue, type ClassWork } from '@/lib/teacher';

import { Mark, Pill, Row } from './ui';

/** A piece of class work in a student's list: what it is, when it's due, or how it went. */
export function StudentWorkRow({ w, first, showClass }: { w: ClassWork; first: boolean; showClass?: boolean }) {
  const { t } = useTranslation('teacher');
  const kind = t(`kinds.${w.kind}`);
  return (
    <Row
      first={first}
      mark={<Mark icon={KIND_ICON[w.kind]} color={w.done ? Colors.success : Colors.primary} />}
      title={w.title}
      subtitle={showClass ? `${w.className} · ${kind}` : kind}
      end={
        w.done ? (
          <Pill
            text={w.score !== null && w.total ? t('student.scored', { score: w.score, total: w.total }) : t('work.done')}
            color={Colors.success}
          />
        ) : (
          <Pill text={relativeDue(w.dueAt)} color={isPast(w.dueAt) ? Colors.danger : Colors.reward} />
        )
      }
      onPress={() => router.push(`/class-work/${w.id}`)}
    />
  );
}
