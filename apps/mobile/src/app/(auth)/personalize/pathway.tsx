import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { TextField } from '@/components/auth/text-field';
import { ChoiceChip, ChipWrap } from '@/components/personalize/choice-chip';
import { StepScreen } from '@/components/personalize/step-screen';
import { Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { PATHWAYS, learnerKey } from '@/lib/personalization';
import { usePersonalization } from '@/lib/personalization-store';
import { schoolsApi, type SchoolCard } from '@/lib/schools';

export default function PathwayScreen() {
  const { profile, update } = usePersonalization();
  const { t } = useTranslation('personalize');
  const type = learnerKey(profile.learnerType);
  const path = PATHWAYS[type];
  const { t: tSchools } = useTranslation('schools');

  // University students can pick a listed school: its exact name is what "Your school" recognises
  // after sign-up, to offer their programme and course codes. (Other learners aren't asked for a school here.)
  const offersSchools = type === 'university';
  const [schools, setSchools] = useState<SchoolCard[]>([]);
  const typed = profile.institution.trim();
  useEffect(() => {
    if (!offersSchools || typed.length < 2) return;
    let stale = false;
    const timer = setTimeout(() => {
      schoolsApi
        .find(typed)
        .then((r) => !stale && setSchools(r.schools.slice(0, 4)))
        .catch(() => {});
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [offersSchools, typed]);
  const suggestions = offersSchools && typed.length >= 2 ? schools.filter((s) => s.name !== typed) : [];

  return (
    <StepScreen
      step="pathway"
      title={t(`pathways.${type}.title`)}
      subtitle={t(`pathways.${type}.subtitle`)}
      canContinue={!!profile.track}>
      <ChipWrap>
        {path.tracks.map((o) => (
          <ChoiceChip
            key={o.id}
            label={o.label}
            emoji={o.emoji}
            selected={profile.track === o.id}
            // The track drives subject suggestions, so a new track clears picked subjects.
            onPress={() => update({ track: o.id, subjects: profile.track === o.id ? profile.subjects : [] })}
          />
        ))}
      </ChipWrap>
      <View style={{ marginTop: Spacing.sm }}>
        <TextField
          label={t(`pathways.${type}.institutionLabel`)}
          icon="business-outline"
          placeholder={t(`pathways.${type}.institutionPlaceholder`)}
          value={profile.institution}
          onChangeText={(institution) => update({ institution })}
          autoCapitalize="words"
          returnKeyType="done"
        />
        {suggestions.length > 0 && (
          <View style={{ gap: Spacing.xs, marginTop: Spacing.sm }}>
            <Text variant="small" color={Colors.textSecondary}>
              {tSchools('onboarding.suggestions')} · {tSchools('onboarding.hint')}
            </Text>
            <ChipWrap>
              {suggestions.map((s) => (
                <ChoiceChip key={s.id} label={s.name} emoji="🏫" selected={false} onPress={() => update({ institution: s.name })} />
              ))}
            </ChipWrap>
          </View>
        )}
      </View>
    </StepScreen>
  );
}
