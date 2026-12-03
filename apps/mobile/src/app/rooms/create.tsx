import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Screen, ScreenHeader, Text } from '@/components/ui';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { errorText } from '@/i18n/errors';
import { roomsApi } from '@/lib/rooms';

/** Create a study room: a name and an optional subject. Only people you invite, or who have the code, can join. */
export default function CreateRoom() {
  const { t } = useTranslation('rooms');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setNote(null);
    try {
      const { room } = await roomsApi.create({
        name: name.trim(),
        ...(subject.trim() && { subject: subject.trim() }),
      });
      router.replace(`/rooms/${room.id}?invite=1` as Href);
    } catch (e) {
      setNote(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen withTabBar={false}>
      <ScreenHeader eyebrow={t('title')} title={t('newRoom')} />
      <View style={{ gap: 6 }}>
        <Text variant="small" color={Colors.textSecondary} style={{ fontFamily: Fonts.semibold }}>
          {t('name')}
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('namePlaceholder')}
          placeholderTextColor={Colors.textMuted}
          maxLength={40}
          accessibilityLabel={t('name')}
          style={styles.input}
        />
      </View>
      <View style={{ gap: 6 }}>
        <Text variant="small" color={Colors.textSecondary} style={{ fontFamily: Fonts.semibold }}>
          {t('subject')}
        </Text>
        <TextInput
          value={subject}
          onChangeText={setSubject}
          placeholder={t('subjectPlaceholder')}
          placeholderTextColor={Colors.textMuted}
          maxLength={40}
          accessibilityLabel={t('subject')}
          style={styles.input}
        />
      </View>
      <View style={styles.choice}>
        <Ionicons name="lock-closed" size={22} color={Colors.primary} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong">{t('who')}</Text>
          <Text variant="small" color={Colors.textSecondary}>
            {t('private.body')}
          </Text>
        </View>
      </View>
      {!!note && (
        <Text variant="small" color={Colors.danger}>
          {note}
        </Text>
      )}
      <Button
        title={t('createButton')}
        icon="add-circle"
        loading={busy}
        disabled={!name.trim()}
        onPress={() => void create()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 52,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    color: Colors.text,
    fontFamily: Fonts.regular,
    fontSize: 16,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
});
