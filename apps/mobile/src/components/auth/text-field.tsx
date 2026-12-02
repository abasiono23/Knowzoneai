import { Ionicons } from '@expo/vector-icons';
import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps, type TextInputInstance } from 'react-native';

import { Text } from '@/components/ui';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';

type Props = TextInputProps & {
  label: string;
  icon?: string;
  error?: string | null;
  hint?: string;
  password?: boolean;
  ref?: Ref<TextInputInstance>;
};

export function TextField({ label, icon, error, hint, password, ref, style, ...props }: Props) {
  void icon;
  const { t } = useTranslation('auth');
  const hidable = password || !!props.secureTextEntry;
  // Password fields start hidden; the eye shows what was typed, to catch a typo before sending.
  const [shown, setShown] = useState(false);

  return (
    <View style={styles.field}>
      <Text variant="small" color={Colors.textSecondary} style={styles.label}>
        {label}
      </Text>
      <View>
        <TextInput
          {...props}
          ref={ref}
          placeholderTextColor={Colors.textMuted}
          selectionColor={Colors.primary}
          accessibilityLabel={props.accessibilityLabel ?? label}
          secureTextEntry={hidable && !shown}
          autoCorrect={false}
          style={[styles.input, hidable && styles.inputWithEye, error && styles.inputError, style]}
        />
        {hidable && (
          <Pressable
            onPress={() => setShown((s) => !s)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={shown ? t('shared.hidePassword') : t('shared.showPassword')}
            style={styles.eye}>
            <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={22} color={Colors.textSecondary} />
          </Pressable>
        )}
      </View>
      {error ? (
        <Text variant="small" color={Colors.danger}>
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small" color={Colors.textMuted}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontFamily: Fonts.semibold },
  input: {
    minHeight: 52,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    color: Colors.text,
    fontFamily: Fonts.regular,
    fontSize: 16,
  },
  // Room for the eye at the end of the field (the right in English, the left in Arabic).
  inputWithEye: { paddingEnd: 52 },
  eye: {
    position: 'absolute',
    end: 0,
    top: 0,
    bottom: 0,
    width: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputError: { borderColor: Colors.danger },
});
