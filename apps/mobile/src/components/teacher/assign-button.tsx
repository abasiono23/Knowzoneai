import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import type { AssignmentKind } from '@/lib/teacher';

/** The library pages a class can be sent to, and the kind of work each one becomes. */
const ASSIGNABLE: { path: RegExp; kind: AssignmentKind }[] = [
  { path: /^\/exams\/paper\/[\w-]+/, kind: 'quiz' },
  { path: /^\/kora\/[\w-]+/, kind: 'kora' },
  { path: /^\/books\/video\/[\w-]+\/[\w-]+\/[\w-]+/, kind: 'video' },
  { path: /^\/videos\/(?!create|mine|generate)[\w-]+/, kind: 'video' },
  { path: /^\/books\/(read\/[\w-]+|summary\/[\w-]+\/[\w-]+)/, kind: 'reading' },
  { path: /^\/courses\/(?!category|instructor)[\w-]+/, kind: 'reading' },
];

/** What "Assign to a class" would set from this page, or null when the page isn't a library item. */
export function assignable(pathname: string) {
  for (const a of ASSIGNABLE) {
    const m = pathname.match(a.path);
    if (!m) continue;
    const link = m[0];
    return a.kind === 'quiz'
      ? { kind: a.kind, paperId: link.split('/')[3]! }
      : { kind: a.kind, link };
  }
  return null;
}

/**
 * For teachers, on a book, a summary, a video, a Kora lesson, a course or a practice paper: a button
 * that opens the new-assignment form with that page already chosen. Shown by the root layout, so the
 * library screens themselves stay exactly as students see them.
 */
export function AssignButton() {
  const { t } = useTranslation('teacher');
  const insets = useSafeAreaInsets();
  const path = usePathname();
  // Never over a paper someone is sitting.
  const item = path.endsWith('/sit') ? null : assignable(path);
  if (!item) return null;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/assignment/new', params: item })}
      accessibilityRole="button"
      accessibilityLabel={t('assignToClass')}
      style={({ pressed }) => [styles.button, { bottom: insets.bottom + 84, opacity: pressed ? 0.85 : 1 }]}>
      <Ionicons name="paper-plane" size={18} color={Colors.textOnAccent} />
      <Text variant="bodyStrong" color={Colors.textOnAccent} style={{ fontSize: 15 }}>
        {t('assignToClass')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    end: Spacing.md,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 48,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
});
