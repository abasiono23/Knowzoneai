import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { showUpgrade } from '@/lib/billing/use-access';

const LOCKS = {
  'study-plans': { key: 'studyPlans', icon: 'calendar', plan: 'PLUS' },
  insights: { key: 'insights', icon: 'analytics', plan: 'PRO' },
} as const;

/**
 * Stands where a Plus or Pro feature would be for someone whose plan doesn't include it: what it is,
 * and a button to the upgrade screen. Never shown while everything is free (see lib/billing/access.ts).
 */
export function PlanLock({ reason }: { reason: keyof typeof LOCKS }) {
  const { t } = useTranslation('billing');
  const lock = LOCKS[reason];
  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Ionicons name={lock.icon} size={20} color={Colors.primary} />
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {t(`upgrade.reasons.${lock.key}.title`)}
        </Text>
        <Ionicons name="lock-closed" size={16} color={Colors.textMuted} />
      </View>
      <Text variant="small" color={Colors.textSecondary}>
        {t(`upgrade.reasons.${lock.key}.body`)}
      </Text>
      <Button
        variant="secondary"
        title={lock.plan === 'PRO' ? t('actions.getPro') : t('actions.getPlus')}
        icon="rocket"
        onPress={() => showUpgrade(reason)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm, borderColor: Colors.primary + '55' },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
});
