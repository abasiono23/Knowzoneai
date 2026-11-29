import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ProfileAvatar } from '@/components/rewards/reward-ui';
import { SettingsLink, SettingsSection } from '@/components/settings/rows';
import { Column, Columns, Page, Panel, Pill } from '@/components/teacher/ui';
import { Button, Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { formatNumber } from '@/i18n';
import { regionLabel, regionOf } from '@/lib/region';
import { useSession } from '@/lib/session';

/** The teacher's account: profile and school, plan and billing (the app's own billing pages), settings. */
export default function TeacherAccountScreen() {
  const { t } = useTranslation('teacher');
  const { t: tc } = useTranslation();
  const { user } = useSession();
  if (!user) return null;
  const plan = tc(user.plan === 'PRO' ? 'desktop.planPro' : user.plan === 'PLUS' ? 'desktop.planPlus' : 'desktop.planFree');

  return (
    <Page tabs>
      <Text variant="display" style={{ fontSize: 28, lineHeight: 34 }}>
        {t('account.title')}
      </Text>

      <Panel style={styles.profile}>
        <Pressable
          onPress={() => router.push('/settings/photo')}
          accessibilityRole="button"
          accessibilityLabel={t('account.changePhoto')}>
          <ProfileAvatar size={72} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text variant="title" numberOfLines={1} style={{ fontSize: 22 }}>
            {user.name}
          </Text>
          <Text variant="small" color={Colors.textSecondary} numberOfLines={1}>
            {user.email}
          </Text>
          <View style={styles.pills}>
            <Pill text={t('account.role')} />
            {!!user.school && <Pill text={user.school} color={Colors.success} />}
          </View>
        </View>
      </Panel>

      <Columns>
        <Column>
          <SettingsSection title={t('account.profile')}>
            <SettingsLink
              icon="person-outline"
              label={t('account.editProfile')}
              onPress={() => router.push('/settings/edit-profile')}
            />
            <SettingsLink
              icon="school-outline"
              label={t('account.school')}
              value={user.school || t('account.addSchool')}
              onPress={() => router.push('/settings/edit-profile')}
            />
            <SettingsLink
              icon="earth-outline"
              label={t('account.region')}
              value={regionLabel(regionOf(user))}
              onPress={() => router.push('/settings/region')}
            />
            <SettingsLink
              icon="language-outline"
              label={t('account.language')}
              onPress={() => router.push('/settings/language')}
              last
            />
          </SettingsSection>

          <SettingsSection title={t('account.billing')} footer={t('account.billingNote')}>
            <SettingsLink
              icon="card-outline"
              color={Colors.reward}
              label={t('account.plan')}
              value={plan}
              onPress={() => router.push('/billing')}
            />
            <SettingsLink
              icon="sparkles-outline"
              color={Colors.reward}
              label={t('account.credits')}
              value={formatNumber(user.aiCredits)}
              onPress={() => router.push('/billing/compare')}
            />
            <SettingsLink
              icon="receipt-outline"
              color={Colors.reward}
              label={t('account.payments')}
              onPress={() => router.push('/billing/history')}
              last
            />
          </SettingsSection>
        </Column>

        <Column>
          <SettingsSection title={t('account.settings')}>
            <SettingsLink
              icon="notifications-outline"
              color={Colors.info}
              label={t('account.notifications')}
              onPress={() => router.push('/settings/notifications')}
            />
            <SettingsLink
              icon="shield-checkmark-outline"
              color={Colors.info}
              label={t('account.privacy')}
              onPress={() => router.push('/settings/privacy')}
            />
            <SettingsLink
              icon="settings-outline"
              color={Colors.info}
              label={t('account.allSettings')}
              onPress={() => router.push('/settings')}
            />
            <SettingsLink
              icon="help-buoy-outline"
              color={Colors.info}
              label={t('account.help')}
              onPress={() => router.push('/help')}
              last
            />
          </SettingsSection>

          <SettingsSection title={t('account.privacyTitle')}>
            <View style={styles.note}>
              <Text variant="small" color={Colors.textSecondary}>
                {t('account.privacyNote')}
              </Text>
            </View>
          </SettingsSection>

          <Button
            variant="secondary"
            title={t('account.logOut')}
            icon="log-out-outline"
            onPress={() => router.push('/settings/logout')}
          />
        </Column>
      </Columns>
    </Page>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  note: { padding: 14 },
});
