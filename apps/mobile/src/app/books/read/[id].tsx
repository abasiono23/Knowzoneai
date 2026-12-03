import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookView } from '@/components/books/book-view';
import { Text } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { useFlipStyle } from '@/i18n/provider';
import { booksApi, readerAllows } from '@/lib/books';
import { rememberPage, savedBook, savedUri } from '@/lib/reader';

type Source = { uri: string; local: boolean; title: string; hosts: string[] };

/**
 * Reading a free book inside Knowzone: the saved copy when there is one (works offline), otherwise
 * the book's online reader. Saved PDFs open on the page the reader was last on.
 *
 * The screen is opened with a book's id and nothing else. Where the book is read comes from the server's
 * book lists (never from the link that opened this screen), and only an https address on one of the sites
 * books are read on is shown: a link made to look like a book can't put another site inside the app.
 */
export default function ReadBook() {
  const { t } = useTranslation('books');
  const flip = useFlipStyle();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [source, setSource] = useState<Source | null>(null);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      const saved = await savedBook(id).catch(() => null);
      if (saved) {
        const uri = await savedUri(saved);
        if (live) setSource({ uri, local: true, title: saved.title, hosts: [] });
        return;
      }
      const { book, hosts } = await booksApi.reader(id);
      if (!live) return;
      if (readerAllows(book.readUrl, hosts)) setSource({ uri: book.readUrl, local: false, title: book.title, hosts });
      else setRefused(true);
    })().catch(() => live && setRefused(true));
    return () => {
      live = false;
    };
  }, [id]);

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <SafeAreaView edges={['top']} style={styles.top}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          hitSlop={10}
          style={styles.round}>
          <Ionicons name="chevron-back" size={22} color={Colors.text} style={flip} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {source?.title ?? ''}
          </Text>
          {source && (
            <Text variant="small" color={source.local ? Colors.success : Colors.textSecondary} style={{ fontSize: 12 }}>
              {source.local ? t('shelf.readingSaved') : t('shelf.readingOnline')}
            </Text>
          )}
        </View>
      </SafeAreaView>
      {source ? (
        <BookView uri={source.uri} local={source.local} hosts={source.hosts} onPage={(page) => void rememberPage(id, page)} />
      ) : (
        <View style={styles.center}>
          <Text variant="small" color={Colors.textSecondary} style={{ textAlign: 'center' }}>
            {refused ? t('shelf.cantOpen') : t('shelf.opening')}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceRaised,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
});
