import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useFlipStyle } from '@/i18n/provider';
import { programmeHref, schoolHref, useMySchool } from '@/lib/schools';

/**
 * "Your school" on Explore and in the books area: the student's saved school and programme, or the way
 * to find theirs. A school whose name they typed in onboarding is offered with one tap.
 */
export function YourSchoolCard() {
  const { t } = useTranslation('schools');
  const flip = useFlipStyle();
  const { mine } = useMySchool();
  const school = mine?.school;

  const open = () =>
    router.push(
      (school ? (mine.programme ? programmeHref(school.id, mine.programme.id) : schoolHref(school.id)) : '/schools') as Href,
    );
  const line = school
    ? mine.programme
      ? t('card.programme', { programme: mine.programme.name })
      : t('card.choose')
    : t('card.body');

  return (
    <View style={styles.card}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${school ? school.name : t('card.find')}. ${line}`}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.85 }]}>
        <View style={styles.icon}>
          <Ionicons name="business" size={26} color={Colors.primary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="label" color={Colors.primary}>
            {t('card.title').toUpperCase()}
          </Text>
          <Text variant="heading">{school ? school.name : t('card.find')}</Text>
          <Text variant="small" color={Colors.textSecondary}>
            {line}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={Colors.textMuted} style={flip} />
      </Pressable>
      {!school && <SchoolSuggestion inCard />}
    </View>
  );
}

/** "Is NOUN your school?": offered when the name typed in onboarding is a listed school. One tap saves it. */
export function SchoolSuggestion({ inCard }: { inCard?: boolean }) {
  const { t } = useTranslation('schools');
  const { mine, choose } = useMySchool();
  const [busy, setBusy] = useState(false);
  const suggestion = mine?.suggestion;
  if (!suggestion || mine?.school) return null;
  return (
    <View style={[styles.suggest, inCard ? styles.suggestInCard : styles.suggestAlone]}>
      <Text variant="bodyStrong">{t('card.suggest', { school: suggestion.name })}</Text>
      <Button
        title={t('card.suggestYes')}
        variant="secondary"
        icon="checkmark"
        loading={busy}
        onPress={() => {
          setBusy(true);
          choose(suggestion.id)
            .catch(() => {})
            .finally(() => setBusy(false));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
  },
  main: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md, minHeight: 88 },
  icon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primarySoft,
  },
  suggest: { gap: Spacing.sm, padding: Spacing.md, backgroundColor: Colors.surfaceRaised },
  suggestInCard: { borderTopWidth: 1, borderTopColor: Colors.border },
  suggestAlone: { borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.borderStrong },
});
