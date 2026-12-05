import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Button, Card, Text } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useSession } from '@/lib/session';

export type DrawResult = 'ok' | 'error' | 'no-credits' | 'unavailable';

type Props = {
  /** The drawing, once made: a URL to an SVG file, or an inline `data:image/svg+xml` URI (demo). */
  image?: string;
  /** False where drawing isn't possible. */
  canDraw: boolean;
  onDraw: () => Promise<DrawResult>;
};

const DEFAULT_RATIO = 800 / 600;

/** Reads the aspect ratio from an SVG's viewBox so the drawing keeps its shape. */
function ratioFromSvg(svg: string): number {
  const m = svg.match(/viewBox\s*=\s*["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)/i);
  const w = m && parseFloat(m[1]!);
  const h = m && parseFloat(m[2]!);
  return w && h ? w / h : DEFAULT_RATIO;
}

/** An inline `data:image/svg+xml` URI → its SVG text, or null if it isn't one. */
function svgFromDataUri(uri: string): string | null {
  const m = uri.match(/^data:image\/svg\+xml(;base64)?,(.*)$/s);
  if (!m) return null;
  const body = m[2]!;
  if (m[1]) {
    // base64 variant (the app's own mock uses the url-encoded form below, so this is just a safety net).
    try {
      return typeof atob === 'function' ? atob(body) : null;
    } catch {
      return null;
    }
  }
  try {
    return decodeURIComponent(body);
  } catch {
    return null;
  }
}

/** Shows a drawn SVG diagram: an <img> on web (scripts disabled), react-native-svg on phones. */
function DiagramImage({ uri }: { uri: string }) {
  const { t } = useTranslation('tutor');
  const inline = svgFromDataUri(uri);
  const [xml, setXml] = useState<string | null>(inline);
  const [failed, setFailed] = useState(false);

  // Native needs the SVG text to render; fetch it from the file URL when it isn't inline already.
  useEffect(() => {
    if (Platform.OS === 'web' || inline) return;
    let active = true;
    fetch(uri)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error('fetch failed'))))
      .then((text) => {
        if (!active) return;
        if (/<svg[\s>]/i.test(text)) setXml(text);
        else setFailed(true);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [uri, inline]);

  if (failed) return null;

  const ratio = xml ? ratioFromSvg(xml) : DEFAULT_RATIO;
  const content =
    Platform.OS === 'web' ? (
      <Image
        source={{ uri }}
        style={[styles.image, { aspectRatio: ratio }]}
        contentFit="contain"
        accessibilityLabel={t('diagram.alt')}
        transition={200}
      />
    ) : xml ? (
      <View style={[styles.image, { aspectRatio: ratio }]} accessibilityLabel={t('diagram.alt')}>
        <SvgXml xml={xml} width="100%" height="100%" />
      </View>
    ) : (
      <View style={[styles.image, styles.loading, { aspectRatio: ratio }]}>
        <ActivityIndicator color={Colors.primary} />
      </View>
    );

  return (
    <Card style={{ gap: Spacing.xs, padding: Spacing.sm }}>
      {content}
      <Text variant="small" color={Colors.textMuted} center style={{ fontSize: 12 }}>
        {t('diagram.caption')}
      </Text>
    </Card>
  );
}

/**
 * A diagram drawn by AI on request (tutor answers, study packs). Each new drawing uses 1 AI credit,
 * refunded if it fails; once drawn it's kept and shown here.
 */
export function AiDiagram({ image, canDraw, onDraw }: Props) {
  const { t } = useTranslation('tutor');
  const { user } = useSession();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DrawResult | null>(null);

  if (image) return <DiagramImage uri={image} />;
  if (!canDraw) return null;

  const credits = user?.aiCredits ?? 0;
  const draw = async () => {
    setBusy(true);
    setResult(null);
    setResult(await onDraw());
    setBusy(false);
  };

  return (
    <Card style={{ gap: Spacing.sm }}>
      <View style={styles.row}>
        <View style={styles.icon}>
          <Ionicons name="image" size={20} color={Colors.primary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong">{t('diagram.title')}</Text>
          <Text variant="small" color={Colors.textSecondary}>
            {busy ? t('diagram.drawing') : t('diagram.body', { credits })}
          </Text>
        </View>
      </View>
      {result === 'error' && (
        <Text variant="small" color={Colors.danger} accessibilityLiveRegion="polite">
          {t('diagram.failed')}
        </Text>
      )}
      {result === 'no-credits' || (credits < 1 && !busy) ? (
        <>
          <Text variant="small" color={Colors.textSecondary}>
            {t('diagram.noCredits')}
          </Text>
          <Button variant="secondary" icon="gift" title={t('diagram.getCredits')} onPress={() => router.push('/referrals')} />
        </>
      ) : (
        <Button variant="secondary" icon="color-palette" title={t('diagram.draw')} loading={busy} onPress={draw} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', aspectRatio: DEFAULT_RATIO, borderRadius: Radius.md, backgroundColor: '#fff', overflow: 'hidden' },
  loading: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'center' },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary + '22',
  },
});
