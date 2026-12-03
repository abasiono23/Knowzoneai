import { createElement } from 'react';
import { View } from 'react-native';

/**
 * Web version: the book's online reader in a frame. The frame is sandboxed (the book's page can run and
 * open links in a new tab, but can't move the app's own page anywhere), and the site's Content-Security-Policy
 * (vercel.json) only lets the sites books are read on be framed at all.
 */
export function BookView({ uri }: { uri: string; local: boolean; hosts?: string[]; onPage?: (page: number) => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      {createElement('iframe', {
        src: uri,
        title: 'Book',
        sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox',
        referrerPolicy: 'no-referrer',
        style: { border: 0, width: '100%', height: '100%' },
      })}
    </View>
  );
}
