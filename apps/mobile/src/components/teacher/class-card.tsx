import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { useFlipStyle } from '@/i18n/provider';
import { subjectLabel } from '@/lib/personalization';
import { tint, type ClassSummary } from '@/lib/teacher';

import { Bar, pct, Pill } from './ui';

/** A class in a list: its colour, name, students, open work and average quiz score. */
export function ClassCard({ c }: { c: ClassSummary }) {
  const { t } = useTranslation('teacher');
  const flip = useFlipStyle();
  return (
    <Pressable
      onPress={() => router.push(`/class/${c.id}`)}
      accessibilityRole="button"
      accessibilityLabel={t('classCard.a11y', { name: c.name, count: c.studentCount })}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.card,
        (pressed || hovered) && { borderColor: Colors.borderStrong },
      ]}>
      <View style={styles.top}>
        <View style={[styles.mark, { backgroundColor: tint(c.color) }]}>
          <Ionicons name="people" size={20} color={c.color} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="heading" numberOfLines={1} style={{ fontSize: 17 }}>
            {c.name}
          </Text>
          <Text variant="small" color={Colors.textSecondary} numberOfLines={1}>
            {subjectLabel(c.subject)}
          </Text>
        </View>
        {c.archived && <Pill text={t('classCard.archived')} color={Colors.textMuted} />}
        <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} style={flip} />
      </View>
      <View style={styles.meta}>
        <Meta icon="people-outline" text={t('classCard.students', { count: c.studentCount })} />
        <Meta icon="document-text-outline" text={t('classCard.active', { count: c.activeAssignments })} />
      </View>
      {c.studentCount === 0 ? (
        <Text variant="small" color={Colors.textSecondary}>
          {t('classCard.shareCode', { code: c.joinCode })}
        </Text>
      ) : (
        <View style={{ gap: 6 }}>
          <View style={styles.meta}>
            <Text variant="small" color={Colors.textSecondary}>
              {t('classCard.average')}
            </Text>
            <Text variant="small" style={{ fontFamily: 'Manrope_700Bold' }}>
              {pct(c.avgScore)}
            </Text>
          </View>
          <Bar value={c.avgScore ?? 0} color={c.avgScore === null ? Colors.surfaceRaised : undefined} />
        </View>
      )}
    </Pressable>
  );
}

function Meta({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name={icon} size={15} color={Colors.textMuted} />
      <Text variant="small" color={Colors.textSecondary}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    flexBasis: 300,
    gap: Spacing.sm,
    padding: 14,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  mark: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
});
