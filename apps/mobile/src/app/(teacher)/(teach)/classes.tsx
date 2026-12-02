import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ClassCard } from '@/components/teacher/class-card';
import { Empty, Page, Segment, TextButton } from '@/components/teacher/ui';
import { Button, Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { errorText } from '@/i18n/errors';
import { showUpgrade, useAccess } from '@/lib/billing/use-access';
import { teacherApi, type ClassSummary } from '@/lib/teacher';

export default function ClassesScreen() {
  const { t } = useTranslation('teacher');
  const [classes, setClasses] = useState<ClassSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState<'active' | 'archived'>('active');
  const { maxClasses } = useAccess();

  const load = useCallback(() => {
    setError(null);
    teacherApi
      .classes()
      .then((r) => setClasses(r.classes))
      .catch((e) => setError(errorText(e, t('loadFailed'))));
  }, [t]);
  useFocusEffect(load);

  const archived = classes?.filter((c) => c.archived) ?? [];
  const list = classes?.filter((c) => (show === 'archived' ? c.archived : !c.archived)) ?? [];
  // The Free plan has room for one active class: another one opens the upgrade screen, never a dead end.
  const full = maxClasses !== null && !!classes && classes.filter((c) => !c.archived).length >= maxClasses;
  const create = () => (full ? showUpgrade('classes') : router.push('/class/new'));

  return (
    <Page tabs>
      <View style={styles.header}>
        <Text variant="display" style={{ flex: 1, fontSize: 28, lineHeight: 34 }}>
          {t('classes.title')}
        </Text>
        <Button title={t('classes.create')} icon="add" onPress={create} />
      </View>

      {archived.length > 0 && (
        <Segment
          value={show}
          onChange={setShow}
          options={[
            { id: 'active', label: t('classes.active') },
            { id: 'archived', label: t('classes.archived', { count: archived.length }) },
          ]}
        />
      )}

      {error && !classes ? (
        <Empty icon="cloud-offline-outline" title={error}>
          <TextButton title={t('retry')} icon="refresh" onPress={load} />
        </Empty>
      ) : !classes ? (
        <ActivityIndicator color={Colors.primary} />
      ) : list.length === 0 ? (
        <Empty icon="people-outline" title={t('classes.empty')} body={t('classes.emptyBody')} />
      ) : (
        <View style={styles.grid}>
          {list.map((c) => (
            <ClassCard key={c.id} c={c} />
          ))}
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
