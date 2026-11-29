import { Ionicons } from '@expo/vector-icons';
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { LogoMark } from '@/components/brand/logo';
import { LEARN_LINKS } from '@/components/teacher/learn-links';
import { Text } from '@/components/ui';
import { LinearGradient } from '@/components/ui/gradient';
import { Radius, Spacing } from '@/constants/theme';
import { useSession } from '@/lib/session';
import { teacherApi, type ClassSummary } from '@/lib/teacher';

type IconName = keyof typeof Ionicons.glyphMap;
const SECTIONS: {
  id: 'dashboard' | 'classes' | 'materials' | 'account';
  href: string;
  icon: IconName;
  colors: readonly [string, string];
}[] = [
  { id: 'dashboard', href: '/dashboard', icon: 'grid', colors: ['#b18cff', '#6a45ff'] },
  { id: 'classes', href: '/classes', icon: 'people', colors: ['#5ee0c8', '#16a3b8'] },
  { id: 'materials', href: '/materials', icon: 'library', colors: ['#5cc8ff', '#1f8fe0'] },
  { id: 'account', href: '/account', icon: 'person-circle', colors: ['#ff9d6b', '#f0693c'] },
];

/**
 * The teacher app's sidebar on a computer, in the same style as the student one: the sections, the
 * teacher's classes and their account. It takes the bottom tab bar's place at computer width.
 */
export function TeacherSidebar() {
  const { t } = useTranslation('teacher');
  const { user } = useSession();
  const path = usePathname();
  const [classes, setClasses] = useState<ClassSummary[]>([]);

  // Refreshed as the teacher moves around, so a class they just made shows up.
  useEffect(() => {
    let live = true;
    teacherApi
      .classes()
      .then((r) => live && setClasses(r.classes.filter((c) => !c.archived)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [path]);

  const go = (href: string) => router.push(href as Href);
  return (
    <LinearGradient colors={['#2a1490', '#1a0d57']} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={styles.side}>
      <Pressable
        onPress={() => go('/dashboard')}
        accessibilityRole="link"
        accessibilityLabel="Knowzone"
        style={styles.brand}>
        <LogoMark size={34} />
        <View>
          <Text variant="heading" color="#fff">
            Knowzone
          </Text>
          <Text variant="label" color="rgba(255,255,255,0.65)" style={{ fontSize: 10 }}>
            {t('nav.forTeachers')}
          </Text>
        </View>
      </Pressable>

      <Pressable
        onPress={() => go('/assignment/new')}
        accessibilityRole="button"
        accessibilityLabel={t('nav.newAssignment')}>
        {({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => (
          <LinearGradient
            colors={['#7a55ff', '#c04dff']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.primary, (pressed || hovered) && { opacity: 0.88 }]}>
            <Ionicons name="add" size={20} color="#fff" />
            <Text variant="bodyStrong" color="#fff">
              {t('nav.newAssignment')}
            </Text>
          </LinearGradient>
        )}
      </Pressable>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: Spacing.md }} showsVerticalScrollIndicator={false}>
        <View accessibilityRole="menu" accessibilityLabel={t('nav.menu')} style={{ gap: 2 }}>
          {SECTIONS.map((s) => {
            const active = path === s.href || (s.id === 'classes' && path.startsWith('/class/'));
            return (
              <Pressable
                key={s.id}
                onPress={() => go(s.href)}
                accessibilityRole="link"
                accessibilityLabel={t(`nav.${s.id}`)}
                accessibilityState={{ selected: active }}
                style={({ hovered }: { hovered?: boolean }) => [
                  styles.row,
                  active && styles.rowActive,
                  hovered && !active && styles.rowHover,
                ]}>
                <LinearGradient colors={s.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.icon}>
                  <Ionicons name={s.icon} size={16} color="#fff" />
                </LinearGradient>
                <Text variant="body" color="#fff" numberOfLines={1}>
                  {t(`nav.${s.id}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View accessibilityRole="menu" accessibilityLabel={t('nav.learn')} style={{ gap: 2 }}>
          <Text variant="label" color="rgba(255,255,255,0.6)" style={styles.heading}>
            {t('nav.learn')}
          </Text>
          {LEARN_LINKS.map((l) => {
            const active = path === l.href || path.startsWith(`${l.href}/`);
            return (
              <Pressable
                key={l.id}
                onPress={() => go(l.href)}
                accessibilityRole="link"
                accessibilityLabel={t(`materials.libraryItems.${l.id}.title`)}
                accessibilityState={{ selected: active }}
                style={({ hovered }: { hovered?: boolean }) => [
                  styles.row,
                  styles.learnRow,
                  active && styles.rowActive,
                  hovered && !active && styles.rowHover,
                ]}>
                <Ionicons name={l.icon} size={18} color="rgba(255,255,255,0.85)" style={styles.learnIcon} />
                <Text variant="small" color="#fff" numberOfLines={1} style={{ flex: 1 }}>
                  {t(`materials.libraryItems.${l.id}.title`)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {classes.length > 0 && (
          <View style={{ gap: 2 }}>
            <Text variant="label" color="rgba(255,255,255,0.6)" style={styles.heading}>
              {t('nav.yourClasses')}
            </Text>
            {classes.map((c) => {
              const active = path === `/class/${c.id}`;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => go(`/class/${c.id}`)}
                  accessibilityRole="link"
                  accessibilityLabel={c.name}
                  accessibilityState={{ selected: active }}
                  style={({ hovered }: { hovered?: boolean }) => [
                    styles.row,
                    active && styles.rowActive,
                    hovered && !active && styles.rowHover,
                  ]}>
                  <View style={[styles.dot, { backgroundColor: c.color }]} />
                  <Text variant="small" color="#fff" numberOfLines={1} style={{ flex: 1 }}>
                    {c.name}
                  </Text>
                  <Text variant="small" color="rgba(255,255,255,0.6)">
                    {c.studentCount}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Pressable
        onPress={() => go('/account')}
        accessibilityRole="link"
        accessibilityLabel={user?.name}
        style={({ hovered }: { hovered?: boolean }) => [styles.me, hovered && styles.rowHover]}>
        <LinearGradient
          colors={['#2fd8a8', '#1f8fe0']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.avatar}>
          <Text variant="bodyStrong" color="#fff">
            {(user?.name?.trim()[0] ?? '?').toUpperCase()}
          </Text>
        </LinearGradient>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" color="#fff" numberOfLines={1}>
            {user?.name}
          </Text>
          <Text variant="small" color="rgba(255,255,255,0.7)" numberOfLines={1}>
            {user?.school || t('account.role')}
          </Text>
        </View>
      </Pressable>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  side: { width: 272, height: '100%', padding: Spacing.md, gap: Spacing.md },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: 4, minHeight: 44 },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 46,
    borderRadius: Radius.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: Radius.sm,
  },
  rowActive: { backgroundColor: 'rgba(255,255,255,0.16)' },
  rowHover: { backgroundColor: 'rgba(255,255,255,0.09)' },
  icon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  learnRow: { minHeight: 40 },
  learnIcon: { width: 28, textAlign: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginHorizontal: 9 },
  heading: { paddingHorizontal: 8, paddingVertical: 4 },
  me: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: 8, borderRadius: Radius.md },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
