import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { SchoolSuggestion, YourSchoolCard } from '@/components/schools/school-card';
import { Choice, LinkRow, LoadError, SearchInput, Tag } from '@/components/schools/ui';
import { Card, Screen, ScreenHeader, Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { schoolHref, schoolsApi, useMySchool, type SchoolList } from '@/lib/schools';

/** Find your school: search by name, narrow by country, and open a school to see its programmes. */
export default function FindSchoolScreen() {
  const { t } = useTranslation('schools');
  const { mine } = useMySchool();
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  const [country, setCountry] = useState<string | null>(null);
  const [list, setList] = useState<SchoolList | null>(null);
  const [error, setError] = useState(false);

  // Search a moment after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => setQ(input.trim()), 300);
    return () => clearTimeout(timer);
  }, [input]);

  const load = useCallback(() => {
    let stale = false;
    schoolsApi
      .find(q, country ?? undefined)
      .then((r) => !stale && setList(r))
      .catch(() => !stale && setError(true));
    return () => {
      stale = true;
    };
  }, [q, country]);
  useEffect(load, [load]);
  const retry = () => {
    setError(false);
    load();
  };

  const nothingListed = !!list && !list.countries.length;

  return (
    <Screen withTabBar={false}>
      <ScreenHeader eyebrow={t('title').toUpperCase()} title={t('find.heading')} />
      <Text variant="small" color={Colors.textSecondary}>
        {t('find.intro')}
      </Text>

      {mine?.school ? <YourSchoolCard /> : mine?.suggestion ? <SchoolSuggestion /> : null}

      <View style={{ gap: Spacing.sm }}>
        <SearchInput value={input} onChangeText={setInput} label={t('find.search')} />
        {!!list && list.countries.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityRole="radiogroup"
            accessibilityLabel={t('find.countries')}
            contentContainerStyle={{ gap: Spacing.xs }}>
            <Choice label={t('find.allCountries')} selected={!country} onPress={() => setCountry(null)} />
            {list.countries.map((c) => (
              <Choice key={c.code} label={c.name} selected={country === c.code} onPress={() => setCountry(c.code)} />
            ))}
          </ScrollView>
        )}
      </View>

      {error ? (
        <LoadError text={t('find.loadFailed')} onRetry={retry} />
      ) : !list ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.lg }} />
      ) : nothingListed ? (
        <Card style={styles.empty}>
          <Ionicons name="business" size={32} color={Colors.textMuted} />
          <Text variant="heading" center>
            {t('find.empty')}
          </Text>
          <Text variant="small" color={Colors.textSecondary} center>
            {t('find.emptyBody')}
          </Text>
        </Card>
      ) : !list.schools.length ? (
        <Card style={styles.empty}>
          <Ionicons name="search" size={32} color={Colors.textMuted} />
          <Text variant="heading" center>
            {t('find.none', { q })}
          </Text>
          <Text variant="small" color={Colors.textSecondary} center>
            {t('find.noneBody')}
          </Text>
        </Card>
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {list.schools.map((s, i) => {
            const programmes = s.programmes ? t('find.programmes', { count: s.programmes }) : t('find.soon');
            const yours = mine?.school?.id === s.id;
            return (
              <LinkRow
                key={s.id}
                divider={i > 0}
                icon="business"
                title={s.name}
                body={`${s.country} · ${programmes}`}
                label={[s.name, s.country, programmes, s.open && t('find.open'), yours && t('find.yours')].filter(Boolean).join(', ')}
                below={
                  yours || s.open ? (
                    <>
                      {yours && <Tag icon="checkmark-circle" label={t('find.yours')} color={Colors.success} />}
                      {s.open && <Tag icon="globe-outline" label={t('find.open')} />}
                    </>
                  ) : undefined
                }
                onPress={() => router.push(schoolHref(s.id) as Href)}
              />
            );
          })}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xl },
});
