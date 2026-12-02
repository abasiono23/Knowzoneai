import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { OptionCard } from '@/components/personalize/option-card';
import { WizardStep } from '@/components/videos/wizard-step';
import { Text } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { currentLanguage } from '@/i18n';
import { useCreditGate } from '@/lib/billing/credits';
import { useSession } from '@/lib/session';
import { useVideoDraft } from '@/lib/videos/draft';
import { LENGTHS, lengthDescription, lengthLabel } from '@/lib/videos/options';
import { useVideos } from '@/lib/videos/store';

/** Longer explainers are part of Knowzone Plus and Pro. */
const PREMIUM_LENGTHS = ['3m', '5m'];

/**
 * Screen 100: select video length (sets how much Kora teaches, and the credit cost), then generate.
 * The video is a Lesson with Kora, in the app's language: there is no narrator, look or caption style
 * to choose any more, so this is the last step.
 */
export default function VideoLengthScreen() {
  const draft = useVideoDraft();
  const { settings, setSettings } = draft;
  const { user } = useSession();
  const { generateVideo } = useVideos();
  const canSpend = useCreditGate();
  const { t } = useTranslation('videos');
  const free = (user?.plan ?? 'FREE') === 'FREE';
  const credits = LENGTHS.find((l) => l.id === settings.length)?.credits ?? 1;
  return (
    <WizardStep
      step={2}
      title={t('length.title')}
      subtitle={t('length.subtitle')}
      continueLabel={t('captions.generate', { count: credits })}
      canContinue={!!draft.source}
      onContinue={() => {
        if (!draft.source) return;
        if (!canSpend(credits, 'video')) return;
        const id = generateVideo({ title: draft.title, source: draft.source, settings: { ...settings, captions: true, language: currentLanguage() } });
        router.replace(`/videos/generate/${id}`);
      }}>
      {LENGTHS.map((l) => {
        const locked = free && PREMIUM_LENGTHS.includes(l.id);
        return (
          <OptionCard
            key={l.id}
            label={lengthLabel(l.id, t)}
            description={t('length.description', { description: lengthDescription(l.id, t), count: l.scenes })}
            emoji={l.id === '30s' ? '⚡' : l.id === '1m' ? '🎯' : l.id === '3m' ? '📘' : '🎓'}
            badge={locked ? 'PLUS' : t('length.credits', { count: l.credits })}
            selected={settings.length === l.id}
            onPress={() =>
              locked
                ? router.push({ pathname: '/billing/upgrade', params: { reason: 'video-length' } })
                : setSettings({ length: l.id })
            }
          />
        );
      })}
      <Text variant="small" color={Colors.textMuted}>
        {t('length.note')}
      </Text>
    </WizardStep>
  );
}
