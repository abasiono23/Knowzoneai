import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { AuthScreen } from '@/components/auth/auth-screen';
import { Button, Text } from '@/components/ui';
import { Colors } from '@/constants/theme';

/** Frame for the video-generation steps: where the video comes from, then its length. */
export function WizardStep({
  step,
  total = 2,
  title,
  subtitle,
  next,
  canContinue = true,
  continueLabel,
  onContinue,
  children,
}: {
  step: number;
  total?: number;
  title: string;
  subtitle?: string;
  next?: string;
  canContinue?: boolean;
  continueLabel?: string;
  onContinue?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation('videos');
  return (
    <AuthScreen
      step={{ current: step, total }}
      hero={
        <Text variant="label" color={Colors.primary}>
          {t('wizard.step', { step, total })}
        </Text>
      }
      title={title}
      subtitle={subtitle}
      footer={
        <Button
          title={continueLabel ?? t('actions.continue', { ns: 'common' })}
          icon={step === total ? 'sparkles' : undefined}
          disabled={!canContinue}
          onPress={() => {
            onContinue?.();
            if (next) router.push(next as Href);
          }}
        />
      }>
      {children}
    </AuthScreen>
  );
}
