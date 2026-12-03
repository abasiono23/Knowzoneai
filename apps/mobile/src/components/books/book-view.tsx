import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { Colors } from '@/constants/theme';
import { readerFollows } from '@/lib/books';

/**
 * Shows a book inside the app: a saved file (allowed to read its PDF reader files next to it) or
 * the book's online reader. Reports the page in view for saved PDFs.
 *
 * An online book stays on the sites books are read on (`hosts`, from the server) and on its own site:
 * a page that tries to move the reader anywhere else, or to anything that isn't https, simply doesn't open.
 */
export function BookView({
  uri,
  local,
  hosts = [],
  onPage,
}: {
  uri: string;
  local: boolean;
  hosts?: string[];
  onPage?: (page: number) => void;
}) {
  return (
    <WebView
      source={{ uri }}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={(request) => {
        // A saved book is files on this phone: it reads those and nothing on the web.
        if (local) return request.url.startsWith('file:') || request.url.startsWith('about:');
        // Frames inside a book's page (iOS asks about those too) are the book site's own business.
        if (request.isTopFrame === false) return true;
        return readerFollows(request.url, uri, hosts);
      }}
      javaScriptEnabled
      domStorageEnabled
      allowFileAccess={local}
      allowFileAccessFromFileURLs={local}
      allowUniversalAccessFromFileURLs={local}
      setSupportMultipleWindows={false}
      startInLoadingState
      renderLoading={() => (
        <View style={[StyleSheet.absoluteFill, styles.loading]}>
          <ActivityIndicator color={Colors.primary} size="large" />
        </View>
      )}
      onMessage={(e) => {
        try {
          const m = JSON.parse(e.nativeEvent.data) as { page?: number };
          if (m.page) onPage?.(m.page);
        } catch {
          // Not a message from the reader page.
        }
      }}
      style={{ flex: 1, backgroundColor: '#fff' }}
    />
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
});
