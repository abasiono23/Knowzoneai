import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Text } from '@/components/ui';
import { Colors, Fonts, NoWebOutline, Radius, Spacing } from '@/constants/theme';
import { useFlipStyle } from '@/i18n/provider';
import { useDesktop } from '@/lib/use-desktop';

type Icon = keyof typeof Ionicons.glyphMap;

/** A plain search field: a text box with a search icon and a clear button. Nothing moves or focuses itself. */
export function SearchInput({
  value,
  onChangeText,
  label,
  placeholder,
  ...rest
}: TextInputProps & { value: string; onChangeText: (text: string) => void; label: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.search}>
      <Ionicons name="search" size={18} color={Colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor={Colors.textMuted}
        accessibilityLabel={label}
        autoCorrect={false}
        returnKeyType="search"
        style={styles.searchInput}
        {...rest}
      />
      {!!value && (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel={t('actions.clear')}
          hitSlop={8}
          style={styles.clear}>
          <Ionicons name="close-circle" size={20} color={Colors.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

/** A choice in a row of filters or options, tall enough to tap. The chosen one has a tick as well as colour. */
export function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={[styles.choice, selected && styles.choiceOn]}>
      {selected && <Ionicons name="checkmark" size={16} color={Colors.primary} />}
      <Text variant="small" color={selected ? Colors.text : Colors.textSecondary} style={{ fontFamily: Fonts.semibold }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A row that opens something: an icon or short badge, a title, a line under it and a chevron. */
export function LinkRow({
  icon,
  badge,
  title,
  body,
  below,
  right,
  onPress,
  label,
  divider,
}: {
  icon?: Icon;
  /** A course code, shown where the icon would be. */
  badge?: string;
  title: string;
  body?: string;
  /** Tags under the text. */
  below?: ReactNode;
  right?: ReactNode;
  onPress: () => void;
  label?: string;
  divider?: boolean;
}) {
  const flip = useFlipStyle();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label ?? [badge, title, body].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && { backgroundColor: Colors.primarySoft }]}>
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText} numberOfLines={1}>
            {badge}
          </Text>
        </View>
      ) : icon ? (
        <View style={styles.rowIcon}>
          <Ionicons name={icon} size={18} color={Colors.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" style={{ fontSize: 15, lineHeight: 21 }}>
          {title}
        </Text>
        {!!body && (
          <Text variant="small" color={Colors.textSecondary} style={{ fontSize: 13 }}>
            {body}
          </Text>
        )}
        {below ? <View style={styles.below}>{below}</View> : null}
      </View>
      {right}
      <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} style={flip} />
    </Pressable>
  );
}

/** A small label with an icon: "Open university", "Lecturer", "3 credits". */
export function Tag({ icon, label, color = Colors.textSecondary }: { icon?: Icon; label: string; color?: string }) {
  return (
    <View style={styles.tag}>
      {icon && <Ionicons name={icon} size={13} color={color} />}
      <Text style={{ fontFamily: Fonts.bold, fontSize: 12, lineHeight: 16 }} color={color}>
        {label}
      </Text>
    </View>
  );
}

/** A tick box with its sentence. Plain: it doesn't animate. */
export function TickBox({ checked, onChange, label }: { checked: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      style={styles.tick}>
      <View style={[styles.box, checked && styles.boxOn]}>
        {checked && <Ionicons name="checkmark" size={16} color={Colors.textOnAccent} />}
      </View>
      <Text variant="bodyStrong" style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A message in a tinted box, with an icon that says what kind it is (never colour alone). */
export function Notice({ kind, text }: { kind: 'info' | 'success' | 'error'; text: string }) {
  const look = {
    info: { icon: 'information-circle' as Icon, color: Colors.primary, bg: Colors.primarySoft },
    success: { icon: 'checkmark-circle' as Icon, color: Colors.success, bg: Colors.successSoft },
    error: { icon: 'alert-circle' as Icon, color: Colors.danger, bg: Colors.dangerSoft },
  }[kind];
  return (
    <View
      accessibilityRole={kind === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: look.bg }]}>
      <Ionicons name={look.icon} size={18} color={look.color} />
      <Text variant="small" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

/** "Couldn't load" with a retry button. */
export function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: Spacing.sm, alignItems: 'center', paddingVertical: Spacing.lg }}>
      <Ionicons name="cloud-offline" size={28} color={Colors.textMuted} />
      <Text variant="small" color={Colors.textSecondary} center>
        {text}
      </Text>
      <Button title={t('actions.retry')} variant="secondary" onPress={onRetry} />
    </View>
  );
}

/**
 * A form that opens over the page: from the bottom of a phone, in the middle of a computer screen. Its
 * fields sit at the top of a tall panel, so the keyboard doesn't cover them, with nothing that moves.
 */
export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const { t } = useTranslation();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={[styles.sheetWrap, desktop && { justifyContent: 'center' }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('actions.close')} />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            desktop ? styles.sheetDesktop : { marginTop: insets.top + Spacing.lg },
          ]}>
          <View style={styles.sheetHead}>
            <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('actions.close')}
              style={styles.close}>
              <Ionicons name="close" size={22} color={Colors.text} />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: Spacing.md, padding: Spacing.md, paddingBottom: insets.bottom + Spacing.lg }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** A labelled text box for the sheets. */
export function SheetField({ label, multiline, ...rest }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text variant="bodyStrong" style={{ fontSize: 14 }}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={Colors.textMuted}
        accessibilityLabel={label}
        multiline={multiline}
        style={[styles.field, multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: Spacing.sm }]}
        {...rest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  searchInput: { ...NoWebOutline, flex: 1, minHeight: 48, color: Colors.text, fontFamily: Fonts.regular, fontSize: 16 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -Spacing.sm },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  choiceOn: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 60,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: Colors.border },
  below: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primarySoft,
  },
  badge: {
    minWidth: 74,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    alignItems: 'center',
    backgroundColor: Colors.primarySoft,
  },
  badgeText: { fontFamily: Fonts.bold, fontSize: 13, lineHeight: 18, color: Colors.primaryPressed, letterSpacing: 0.3 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
  },
  tick: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 48 },
  box: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.xs, padding: Spacing.sm, borderRadius: Radius.md },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(4, 6, 20, 0.6)' },
  sheet: {
    flexShrink: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  sheetDesktop: { borderRadius: Radius.lg, maxHeight: '90%' },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.xs,
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  field: {
    ...NoWebOutline,
    minHeight: 50,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    color: Colors.text,
    fontFamily: Fonts.regular,
    fontSize: 16,
  },
});
