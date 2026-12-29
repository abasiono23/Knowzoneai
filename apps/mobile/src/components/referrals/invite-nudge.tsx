import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Button, Card, Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';

/**
 * A referral prompt shown at win moments (a strong quiz score, a finished course) — where people are most
 * likely to share. Reuses the existing, fully translated invite strings and routes to the invite screen
 * that already has the WhatsApp / SMS / copy channels, so it adds no new user-facing text.
 */
export function InviteNudge() {
  const { t } = useTranslation('settings');
  return (
    <Animated.View entering={FadeInDown.delay(150)}>
      <Card style={styles.card}>
        <View style={styles.row}>
          <View style={styles.icon}>
            <Ionicons name="gift" size={22} color={Colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{t('profile.inviteTitle')}</Text>
            <Text variant="small" color={Colors.textSecondary}>
              {t('profile.inviteBody')}
            </Text>
          </View>
        </View>
        <Button title={t('profile.shareInvite')} icon="share-social" onPress={() => router.push('/referrals/invite')} />
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
  row: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'center' },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary + '1A',
  },
});
