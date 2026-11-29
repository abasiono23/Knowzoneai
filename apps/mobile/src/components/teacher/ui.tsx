import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookBackground } from '@/components/brand/book-background';
import { Text } from '@/components/ui';
import { Colors, Fonts, NoWebOutline, Radius, Spacing, TabBarHeight } from '@/constants/theme';
import { formatNumber } from '@/i18n';
import { useFlipStyle } from '@/i18n/provider';
import { initials } from '@/lib/teacher';
import { useDesktop } from '@/lib/use-desktop';

type Icon = keyof typeof Ionicons.glyphMap;

/** Shared pieces of the teacher app (and the student's class screens): flat white panels, clear rows. */

export const pct = (n: number | null) =>
  n === null ? '–' : formatNumber(n, { style: 'percent', maximumFractionDigits: 0 });
export const scoreColor = (s: number | null) =>
  s === null ? Colors.textMuted : s >= 0.7 ? Colors.success : s >= 0.5 ? Colors.reward : Colors.danger;

/**
 * A page of the teacher app. On a phone it is one column above the tab bar; on a computer (beside
 * the sidebar) it is wider, so reports can sit in two columns.
 */
export function Page({ children, tabs = false }: { children: ReactNode; tabs?: boolean }) {
  const desktop = useDesktop();
  return (
    <View style={styles.fill}>
      <BookBackground />
      <SafeAreaView style={styles.fill} edges={['top']}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: (tabs && !desktop ? TabBarHeight : 0) + Spacing.xl }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          <View style={[styles.inner, desktop && styles.innerWide]}>{children}</View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/** Side by side on a computer, stacked on a phone. */
export function Columns({ children }: { children: ReactNode }) {
  const desktop = useDesktop();
  return <View style={desktop ? styles.columns : styles.stack}>{children}</View>;
}
export function Column({ children, flex = 1 }: { children: ReactNode; flex?: number }) {
  const desktop = useDesktop();
  return <View style={[styles.stack, desktop && { flex, minWidth: 0 }]}>{children}</View>;
}

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

/** A row in a panel: a mark, a title with a line under it, and something at the end. */
export function Row({
  mark,
  title,
  subtitle,
  end,
  after,
  onPress,
  label,
  first,
  chevron = !!onPress,
}: {
  mark?: ReactNode;
  title: string;
  subtitle?: string;
  end?: ReactNode;
  /** A button of its own at the end of the row (it sits beside the row's button, never inside it). */
  after?: ReactNode;
  onPress?: () => void;
  /** Read out instead of the title when the row is a button. */
  label?: string;
  first?: boolean;
  chevron?: boolean;
}) {
  const flip = useFlipStyle();
  const body = (
    <>
      {mark}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 15 }}>
          {title}
        </Text>
        {!!subtitle && (
          <Text variant="small" color={Colors.textSecondary} numberOfLines={2} style={{ fontSize: 13 }}>
            {subtitle}
          </Text>
        )}
      </View>
      {end}
      {chevron && <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} style={flip} />}
    </>
  );
  if (!onPress)
    return (
      <View style={[styles.row, !first && styles.rowLine]}>
        {body}
        {after}
      </View>
    );
  const press = (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label ?? (subtitle ? `${title}. ${subtitle}` : title)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.row,
        after ? styles.rowInner : !first && styles.rowLine,
        (pressed || hovered) && { backgroundColor: Colors.surfaceRaised },
      ]}>
      {body}
    </Pressable>
  );
  if (!after) return press;
  return (
    <View style={[styles.rowOuter, !first && styles.rowLine]}>
      {press}
      {after}
    </View>
  );
}

export function Mark({ icon, color = Colors.primary }: { icon: Icon; color?: string }) {
  return (
    <View style={[styles.mark, { backgroundColor: `${color}1F` }]}>
      <Ionicons name={icon} size={20} color={color} />
    </View>
  );
}

export function Avatar({ name, color = Colors.primary }: { name: string; color?: string }) {
  return (
    <View style={[styles.avatar, { backgroundColor: `${color}1F` }]} accessible={false}>
      <Text variant="bodyStrong" color={color} style={{ fontSize: 14 }}>
        {initials(name)}
      </Text>
    </View>
  );
}

export function Stat({ value, label, icon, color = Colors.primary }: { value: string; label: string; icon: Icon; color?: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Ionicons name={icon} size={18} color={color} />
      <Text variant="title" style={{ fontSize: 22, lineHeight: 28 }}>
        {value}
      </Text>
      <Text variant="small" color={Colors.textSecondary} style={{ fontSize: 13 }}>
        {label}
      </Text>
    </View>
  );
}
export function StatGrid({ children }: { children: ReactNode }) {
  return <View style={styles.statGrid}>{children}</View>;
}

/** A row of choices where one is on (tabs inside a page, kinds of work). */
export function Segment<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string; icon?: Icon }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on }}
            style={[styles.segmentItem, !!o.icon && styles.segmentStacked, on && styles.segmentOn]}>
            {o.icon && <Ionicons name={o.icon} size={16} color={on ? Colors.primary : Colors.textMuted} />}
            <Text
              variant="small"
              numberOfLines={1}
              color={on ? Colors.primary : Colors.textSecondary}
              style={{ fontFamily: Fonts.semibold, fontSize: 13 }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A big tappable choice with a description (the source of a quiz, the kind of reading). */
export function Choice({
  title,
  description,
  icon,
  selected,
  onPress,
}: {
  title: string;
  description?: string;
  icon: Icon;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={description ? `${title}. ${description}` : title}
      accessibilityState={{ checked: selected }}
      style={[styles.choice, selected && styles.choiceOn]}>
      <Ionicons name={icon} size={20} color={selected ? Colors.primary : Colors.textMuted} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" style={{ fontSize: 15 }}>
          {title}
        </Text>
        {!!description && (
          <Text variant="small" color={Colors.textSecondary} style={{ fontSize: 13 }}>
            {description}
          </Text>
        )}
      </View>
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={20}
        color={selected ? Colors.primary : Colors.borderStrong}
      />
    </Pressable>
  );
}

export function Empty({ icon, title, body, children }: { icon: Icon; title: string; body?: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={28} color={Colors.textMuted} />
      <Text variant="bodyStrong" center>
        {title}
      </Text>
      {!!body && (
        <Text variant="small" color={Colors.textSecondary} center>
          {body}
        </Text>
      )}
      {children}
    </View>
  );
}

/** A small text button for the top of a page or a panel (44 px tall). */
export function TextButton({
  title,
  icon,
  onPress,
  color = Colors.primary,
  disabled,
}: {
  title: string;
  icon?: Icon;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.textButton, { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}>
      {icon && <Ionicons name={icon} size={18} color={color} />}
      <Text variant="small" color={color} style={{ fontFamily: Fonts.bold }}>
        {title}
      </Text>
    </Pressable>
  );
}

export function Pill({ text, color = Colors.primary }: { text: string; color?: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: `${color}1F` }]}>
      <Text variant="label" color={color} style={{ fontSize: 11, letterSpacing: 0.2 }}>
        {text}
      </Text>
    </View>
  );
}

/** A plain multi-line text box (notes, instructions, announcements). */
export function TextArea({ label, style, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text variant="small" color={Colors.textSecondary} style={{ fontFamily: Fonts.semibold }}>
        {label}
      </Text>
      <TextInput
        {...props}
        multiline
        accessibilityLabel={label}
        placeholderTextColor={Colors.textMuted}
        selectionColor={Colors.primary}
        textAlignVertical="top"
        style={[styles.textArea, style]}
      />
    </View>
  );
}

/** A horizontal bar for a score or a share (0–1), with the app's colours for good, middling and low. */
export function Bar({ value, color }: { value: number; color?: string }) {
  const w = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={styles.barTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(w) }}>
      <View style={[styles.barFill, { width: `${w}%`, backgroundColor: color ?? scoreColor(value) }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  inner: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    gap: Spacing.lg,
  },
  innerWide: { maxWidth: 1080, paddingHorizontal: Spacing.xl, paddingTop: Spacing.lg },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.lg },
  stack: { gap: Spacing.lg },
  panel: {
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: 14,
    minHeight: 64,
  },
  rowOuter: { flexDirection: 'row', alignItems: 'center', paddingEnd: 10 },
  rowInner: { flex: 1, minWidth: 0 },
  rowLine: { borderTopWidth: 1, borderTopColor: Colors.border },
  mark: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  stat: {
    flexGrow: 1,
    flexBasis: 150,
    gap: 2,
    padding: 14,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceRaised,
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  // With icons the label sits under its icon, so four choices fit a phone without cutting words short.
  segmentStacked: { flexDirection: 'column', gap: 2, minHeight: 56, paddingVertical: 6 },
  segmentOn: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 60,
    paddingVertical: Spacing.sm,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  choiceOn: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  empty: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
  },
  textButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.sm,
  },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.pill, alignSelf: 'flex-start' },
  textArea: {
    minHeight: 120,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    color: Colors.text,
    fontFamily: Fonts.regular,
    fontSize: 16,
    lineHeight: 22,
    ...NoWebOutline,
  },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: Colors.surfaceRaised, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
});
