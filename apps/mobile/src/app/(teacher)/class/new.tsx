import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScreen } from '@/components/auth/auth-screen';
import { TextField } from '@/components/auth/text-field';
import { SuccessBadge } from '@/components/onboarding/success-badge';
import { ChoiceChip, ChipWrap } from '@/components/personalize/choice-chip';
import { JoinCard } from '@/components/teacher/join-card';
import { Button, Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { errorText } from '@/i18n/errors';
import { upgradeIfRefused } from '@/lib/billing/use-access';
import { subjectLabel, TEACH_LEVELS } from '@/lib/personalization';
import { teacherApi, type ClassSummary } from '@/lib/teacher';

const SUBJECTS = [
  'Mathematics',
  'English Language',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Government',
  'Literature',
  'Computer Studies',
];

export default function NewClassScreen() {
  const { t } = useTranslation('teacher');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('sss');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ClassSummary | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await teacherApi.createClass({ name: name.trim(), subject: subject.trim(), level });
      setCreated(res.class);
    } catch (e) {
      // A second class on the Free plan: the upgrade screen takes this screen's place.
      if (upgradeIfRefused(e, true)) return;
      setError(errorText(e, t('newClass.failed')));
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <AuthScreen
        center
        back={false}
        footer={
          <>
            <Button
              title={t('newClass.addFirstAssignment')}
              icon="add"
              onPress={() => router.replace({ pathname: '/assignment/new', params: { classId: created.id } })}
            />
            <Button
              variant="secondary"
              title={t('newClass.openClass')}
              onPress={() => router.replace(`/class/${created.id}`)}
            />
          </>
        }>
        <SuccessBadge icon="people" />
        <View style={{ gap: Spacing.sm }}>
          <Text variant="display" center>
            {t('newClass.ready', { name: created.name })}
          </Text>
          <Text color={Colors.textSecondary} center>
            {t('newClass.readyHint')}
          </Text>
          <JoinCard name={created.name} code={created.joinCode} />
        </View>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title={t('newClass.title')}
      subtitle={t('newClass.subtitle')}
      footer={
        <>
          {error && (
            <Text variant="small" color={Colors.danger} center>
              {error}
            </Text>
          )}
          <Button
            title={t('newClass.create')}
            onPress={create}
            loading={busy}
            disabled={!name.trim() || !subject.trim()}
          />
        </>
      }>
      <TextField
        label={t('newClass.nameLabel')}
        placeholder={t('newClass.namePlaceholder')}
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        maxLength={60}
      />
      <Text variant="heading">{t('newClass.subject')}</Text>
      <ChipWrap>
        {SUBJECTS.map((s) => (
          <ChoiceChip key={s} label={subjectLabel(s)} selected={subject === s} onPress={() => setSubject(s)} />
        ))}
      </ChipWrap>
      <TextField
        label={t('newClass.otherSubject')}
        placeholder={t('newClass.otherSubjectPlaceholder')}
        value={SUBJECTS.includes(subject) ? '' : subject}
        onChangeText={setSubject}
        autoCapitalize="words"
        maxLength={60}
      />
      <Text variant="heading">{t('newClass.level')}</Text>
      <ChipWrap>
        {TEACH_LEVELS.map((l) => (
          <ChoiceChip key={l.id} label={l.label} selected={level === l.id} onPress={() => setLevel(l.id)} />
        ))}
      </ChipWrap>
      <View style={{ height: Spacing.sm }} />
    </AuthScreen>
  );
}
