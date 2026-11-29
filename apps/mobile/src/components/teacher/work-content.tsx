import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import type { AssignmentKind, WorkContent } from '@/lib/teacher';

import { Panel } from './ui';

type Block = NonNullable<WorkContent['notes']>[number]['blocks'][number];

/**
 * What a reading, video or Kora assignment asks the class to open: the teacher's notes shown right
 * here, or a button to the page in Knowzone (a book, a summary, a video, a Kora lesson) or on YouTube.
 */
export function WorkContentView({ kind, content }: { kind: AssignmentKind; content: WorkContent }) {
  const { t } = useTranslation('teacher');
  const open = () => {
    if (content.href) router.push(content.href as Href);
    else if (content.url) Linking.openURL(content.url).catch(() => {});
  };
  const hasLink = !!content.href || !!content.url;

  return (
    <View style={{ gap: Spacing.sm }}>
      {hasLink && (
        <Panel style={styles.pad}>
          {!!content.title && <Text variant="bodyStrong">{content.title}</Text>}
          <Text variant="small" color={Colors.textSecondary}>
            {t(content.url ? 'work.opensYouTube' : 'work.opensInApp')}
          </Text>
          <Button
            title={t(kind === 'video' ? 'work.watch' : kind === 'kora' ? 'work.openKora' : 'work.openReading')}
            icon={kind === 'video' ? 'play' : 'open-outline'}
            onPress={open}
          />
        </Panel>
      )}
      {!!content.text && (
        <Panel style={styles.pad}>
          <Text selectable>{content.text}</Text>
        </Panel>
      )}
      {(content.summary || content.notes) && (
        <Panel style={styles.pad}>
          {!!content.title && <Text variant="heading">{content.title}</Text>}
          {!!content.summary?.tldr && <Text variant="bodyStrong">{content.summary.tldr}</Text>}
          {content.summary?.overview.map((line, i) => (
            <Text key={i} color={Colors.textSecondary}>
              {line}
            </Text>
          ))}
          {content.notes?.map((section, i) => (
            <View key={i} style={{ gap: Spacing.xs, marginTop: Spacing.xs }}>
              <Text variant="heading" style={{ fontSize: 17 }}>
                {section.heading}
              </Text>
              {section.blocks.map((b, n) => (
                <NoteBlock key={n} block={b} />
              ))}
            </View>
          ))}
        </Panel>
      )}
    </View>
  );
}

function NoteBlock({ block }: { block: Block }) {
  if (block.type === 'list')
    return (
      <View style={{ gap: 4 }}>
        {block.items.map((item, i) => (
          <View key={i} style={styles.bullet}>
            <Text color={Colors.primary}>•</Text>
            <Text style={{ flex: 1 }}>{item}</Text>
          </View>
        ))}
      </View>
    );
  if (!('text' in block)) return null;
  if (block.type === 'h') return <Text variant="bodyStrong">{block.text}</Text>;
  if (block.type === 'formula')
    return (
      <View style={styles.formula}>
        <Text style={{ fontFamily: Fonts.semibold }}>{block.text}</Text>
      </View>
    );
  if (block.type === 'tip' || block.type === 'warning')
    return (
      <View style={[styles.callout, block.type === 'warning' && { backgroundColor: Colors.dangerSoft }]}>
        <Text variant="small">{block.text}</Text>
      </View>
    );
  return <Text>{block.text}</Text>;
}

const styles = StyleSheet.create({
  pad: { padding: 14, gap: Spacing.xs },
  bullet: { flexDirection: 'row', gap: Spacing.xs },
  formula: { padding: Spacing.sm, borderRadius: 10, backgroundColor: Colors.surfaceRaised },
  callout: { padding: Spacing.sm, borderRadius: 10, backgroundColor: Colors.successSoft },
});
