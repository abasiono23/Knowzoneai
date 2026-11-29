import { useTranslation } from 'react-i18next';

import { TextField } from '@/components/auth/text-field';
import { OptionCard } from '@/components/personalize/option-card';
import { StepScreen } from '@/components/personalize/step-screen';
import { examExamples, TEACHER_ROLES } from '@/lib/personalization';
import { usePersonalization } from '@/lib/personalization-store';
import { chosenRegion, DEFAULT_REGION } from '@/lib/region';
import { useSession } from '@/lib/session';

export default function TeacherRoleScreen() {
  const { profile, update } = usePersonalization();
  const { t } = useTranslation('personalize');
  const { user } = useSession();
  const region = profile.region ?? chosenRegion(user);

  return (
    <StepScreen
      step="teacher-role"
      title={t('teacherRole.title')}
      subtitle={t('teacherRole.subtitle')}
      canContinue={!!profile.teacherRole}>
      {TEACHER_ROLES.map((r) => (
        <OptionCard
          key={r.id}
          label={r.label}
          description={
            r.id === 'exam-coach' && (region ?? DEFAULT_REGION) !== DEFAULT_REGION
              ? t('teacherRoles.exam-coach.descriptionFor', { exams: examExamples(region) })
              : r.description
          }
          icon={r.icon}
          color="#FF9F43"
          selected={profile.teacherRole === r.id}
          onPress={() => update({ teacherRole: r.id })}
        />
      ))}
      {/* The school or organisation goes on the teacher's profile; it can be left empty. */}
      <TextField
        label={t('teacherRole.school')}
        placeholder={t('teacherRole.schoolPlaceholder')}
        value={profile.institution}
        onChangeText={(institution) => update({ institution })}
        autoCapitalize="words"
        maxLength={120}
      />
    </StepScreen>
  );
}
