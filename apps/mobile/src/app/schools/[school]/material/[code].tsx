import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookView } from '@/components/books/book-view';
import { LoadError } from '@/components/schools/ui';
import { Button, Text } from '@/components/ui';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { useFlipStyle } from '@/i18n/provider';
import { schoolsApi, type CoursePage } from '@/lib/schools';

/**
 * A school's official course material, read inside Knowzone. Only for schools that have agreed to it (the
 * server's COURSEWARE_IN_APP setting, off by default); for every other school this page just sends the
 * reader to the school's own site. The file is loaded straight from the school's address each time: it is
 * never downloaded, saved, copied or handed to Kora or any other AI.
 */
export default function CourseMaterialScreen() {
  const { school: id, code } = useLocalSearchParams<{ school: string; code: string }>();
  const { t } = useTranslation('schools');
  const flip = useFlipStyle();
  const [page, setPage] = useState<CoursePage | null>(null);
  const [error, setError] = useState(false);

  // The address and the permission both come from the server, never from the link that opened this page.
  const load = useCallback(() => {
    schoolsApi
      .course(id, code)
      .then(setPage)
      .catch(() => setError(true));
  }, [id, code]);
  useEffect(load, [load]);

  const url = page?.course.materialUrl ?? null;
  const inApp = !!page?.school.inAppMaterial && !!url;
  const onSite = () => {
    if (url) Linking.openURL(url).catch(() => {});
  };
  // Android's built-in web view can't show a PDF, so there the material opens in the in-app browser sheet.
  const sheet = Platform.OS === 'android';

  return (
    <View style={styles.fill}>
      <SafeAreaView edges={['top']} style={styles.top}>
        <View style={styles.bar}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/schools' as Href))}
            accessibilityRole="button"
            accessibilityLabel={t('actions.goBack', { ns: 'common' })}
            style={styles.back}>
            <Ionicons name="chevron-back" size={22} color={Colors.text} style={flip} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {page ? `${page.course.code} · ${page.course.title}` : code}
            </Text>
            {page?.course.materialSource && (
              <Text variant="small" color={Colors.textSecondary} numberOfLines={1} style={{ fontSize: 12 }}>
                {page.course.materialSource}
              </Text>
            )}
          </View>
        </View>
        {inApp && (
          <View style={styles.credit}>
            <Text variant="small" color={Colors.textSecondary} style={{ flex: 1, fontSize: 12, lineHeight: 17 }}>
              {t('course.officialMaterial.credit', { school: page.school.name })}
            </Text>
            <Pressable
              onPress={() => router.push('/help/bug')}
              accessibilityRole="link"
              style={styles.link}>
              <Text variant="small" color={Colors.primaryPressed} style={styles.underline}>
                {t('course.officialMaterial.report')}
              </Text>
            </Pressable>
          </View>
        )}
      </SafeAreaView>

      {error ? (
        <LoadError
          text={t('course.loadFailed')}
          onRetry={() => {
            setError(false);
            load();
          }}
        />
      ) : !page ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
      ) : !inApp || sheet ? (
        <View style={styles.center}>
          <Ionicons name="document-text" size={40} color={Colors.primary} />
          <Text variant="heading" center>
            {t('course.officialMaterial.title')}
          </Text>
          {url ? (
            <>
              <Button
                title={t('course.officialMaterial.open')}
                icon={inApp ? 'book' : 'open-outline'}
                onPress={() => (inApp ? void WebBrowser.openBrowserAsync(url).catch(onSite) : onSite())}
                style={{ alignSelf: 'stretch' }}
              />
              <Text variant="small" color={Colors.textSecondary} center>
                {t(inApp ? 'course.officialMaterial.noteInApp' : 'course.officialMaterial.note')}
              </Text>
            </>
          ) : (
            <Text variant="small" color={Colors.textSecondary} center>
              {t('course.material.none')}
            </Text>
          )}
        </View>
      ) : (
        <>
          <BookView uri={url!} local={false} />
          <SafeAreaView edges={['bottom']} style={styles.bottom}>
            <Pressable onPress={onSite} accessibilityRole="link" style={styles.link}>
              <Text variant="small" color={Colors.primaryPressed} style={styles.underline}>
                {t('course.officialMaterial.onSite')}
              </Text>
            </Pressable>
          </SafeAreaView>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: Colors.background },
  top: { backgroundColor: Colors.surface, borderBottomWidth: 1, borderBottomColor: Colors.border },
  bar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  credit: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.surfaceRaised,
  },
  link: { minHeight: 44, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline', fontFamily: Fonts.semibold },
  center: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
  },
  bottom: { alignItems: 'center', backgroundColor: Colors.surface, borderTopWidth: 1, borderTopColor: Colors.border },
});
