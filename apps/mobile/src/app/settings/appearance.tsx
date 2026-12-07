import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { SettingsChoice, SettingsSection, SettingsToggle } from '@/components/settings/rows';
import { Card, Screen, ScreenHeader, Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { TEXT_SCALES, useAppearance } from '@/lib/appearance';
import { KORA_LOOKS, koraCard } from '@/lib/kora/look';
import { useSession } from '@/lib/session';
import { useWorld } from '@/lib/world/store';

/** Screen 193: appearance. */
export default function AppearanceScreen() {
  const { appearance, update } = useAppearance();
  const { user } = useSession();
  const world = useWorld();
  const { t } = useTranslation('settings');
  const student = user?.role !== 'teacher';

  return (
    <Screen withTabBar={false}>
      <ScreenHeader eyebrow={t('eyebrow')} title={t('appearance.title')} />
      <SettingsSection title={t('appearance.theme')}>
        <SettingsChoice label={t('appearance.light')} selected onPress={() => {}} />
        <SettingsChoice
          label={t('appearance.dark')}
          hint={t('appearance.darkHint')}
          selected={false}
          disabled
          badge={t('soon')}
          onPress={() => {}}
        />
        <SettingsChoice
          label={t('appearance.system')}
          selected={false}
          disabled
          badge={t('soon')}
          onPress={() => {}}
          last
        />
      </SettingsSection>

      <SettingsSection title={t('appearance.textSize')}>
        {TEXT_SCALES.map((s, k) => (
          <SettingsChoice
            key={s.value}
            label={t(`appearance.textSizes.${s.key}`)}
            selected={appearance.textScale === s.value}
            onPress={() => update({ textScale: s.value })}
            last={k === TEXT_SCALES.length - 1}
          />
        ))}
      </SettingsSection>
      <Card style={styles.preview}>
        <Text variant="label" color={Colors.textMuted}>
          {t('appearance.preview')}
        </Text>
        <Text variant="heading">{t('appearance.previewTitle')}</Text>
        <Text color={Colors.textSecondary}>{t('appearance.previewBody')}</Text>
      </Card>

      <SettingsSection title={t('appearance.kora.title')}>
        {KORA_LOOKS.map((look, k) => (
          <SettingsChoice
            key={look}
            label={t(`appearance.kora.${look}`)}
            hint={look === 'auto' ? t('appearance.kora.autoHint') : undefined}
            selected={appearance.koraLook === look}
            onPress={() => update({ koraLook: look })}
            last={k === KORA_LOOKS.length - 1}
          />
        ))}
      </SettingsSection>
      <Card style={styles.kora}>
        {/* Auto shares the lessons between the two, so it shows both. */}
        {(appearance.koraLook === 'auto' ? (['dark', 'light'] as const) : [appearance.koraLook]).map((look) => (
          <Image
            key={look}
            source={koraCard(look)}
            style={styles.koraFace}
            contentFit="contain"
            transition={0}
            accessible={false}
          />
        ))}
        <Text color={Colors.textSecondary} style={{ flex: 1 }}>
          {t('appearance.kora.about')}
        </Text>
      </Card>

      <SettingsSection title={t('appearance.motion')}>
        <SettingsToggle
          icon="pause-circle-outline"
          label={t('appearance.reduceMotion')}
          hint={t('appearance.reduceMotionHint')}
          value={appearance.reduceMotion}
          onChange={(reduceMotion) => {
            update({ reduceMotion });
            if (student) world.updateSettings({ reduceMotion });
          }}
          last={!student}
        />
        {student && (
          <SettingsToggle
            icon="phone-portrait-outline"
            label={t('appearance.haptics')}
            hint={t('appearance.hapticsHint')}
            value={world.settings.haptics}
            onChange={(haptics) => world.updateSettings({ haptics })}
            last
          />
        )}
      </SettingsSection>
      <View style={{ height: Spacing.sm }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { gap: Spacing.xs },
  kora: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  koraFace: { width: 60, height: 64 },
});
