import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { joinLink } from '@/lib/teacher';

import { TextButton } from './ui';

/** How students get into a class: the code to type, and the link that opens the app with it filled in. */
export function JoinCard({ name, code }: { name: string; code: string }) {
  const { t } = useTranslation('teacher');
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const link = joinLink(code);

  const copy = async (what: 'code' | 'link') => {
    await Clipboard.setStringAsync(what === 'code' ? code : link).catch(() => {});
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  };
  const share = () => Share.share({ message: t('join.shareMessage', { name, code, link }) }).catch(() => {});

  return (
    <View style={styles.card}>
      <Text variant="label" color={Colors.textMuted}>
        {t('join.codeLabel')}
      </Text>
      <Text style={styles.code} accessibilityLabel={t('join.codeA11y', { code: code.split('').join(' ') })} selectable>
        {code}
      </Text>
      <Text variant="small" color={Colors.textSecondary} numberOfLines={1} selectable>
        {link.replace(/^https?:\/\//, '')}
      </Text>
      <View style={styles.actions}>
        <TextButton
          title={copied === 'code' ? t('join.copied') : t('join.copyCode')}
          icon={copied === 'code' ? 'checkmark' : 'copy-outline'}
          onPress={() => copy('code')}
        />
        <TextButton
          title={copied === 'link' ? t('join.copied') : t('join.copyLink')}
          icon={copied === 'link' ? 'checkmark' : 'link-outline'}
          onPress={() => copy('link')}
        />
        {Platform.OS !== 'web' && <TextButton title={t('join.share')} icon="share-social-outline" onPress={share} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: 4,
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xs,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surfaceRaised,
  },
  code: { fontFamily: Fonts.extrabold, fontSize: 34, lineHeight: 42, letterSpacing: 6, color: Colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
