import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { openMaterial, SOURCE_META } from '@/components/materials/material-card';
import { LEARN_LINKS } from '@/components/teacher/learn-links';
import { Column, Columns, Empty, Mark, Page, Panel, Pill, Row, TextButton } from '@/components/teacher/ui';
import { SectionHeader, Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { useSession } from '@/lib/session';
import { useMaterials } from '@/lib/studio/store';

const CREATE = [
  { id: 'upload', icon: 'cloud-upload', href: '/study/upload' },
  { id: 'topic', icon: 'bulb', href: '/study/topic' },
  { id: 'paste', icon: 'clipboard', href: '/study/paste' },
] as const;


/**
 * Materials: the teacher's own study packs (made by the same AI tools students use, from notes,
 * PDFs or a topic) and Knowzone's library. Anything here can be set as class work.
 */
export default function TeacherMaterialsScreen() {
  const { t } = useTranslation('teacher');
  const { t: ts } = useTranslation('study');
  const { user } = useSession();
  const { materials } = useMaterials();

  return (
    <Page tabs>
      <View style={{ gap: Spacing.xxs }}>
        <Text variant="display" style={{ fontSize: 28, lineHeight: 34 }}>
          {t('materials.title')}
        </Text>
        <Text color={Colors.textSecondary}>{t('materials.subtitle')}</Text>
      </View>

      <Columns>
        <Column>
          <View style={styles.section}>
            <SectionHeader title={t('materials.library')} />
            <Panel>
              {LEARN_LINKS.map((l, i) => (
                <Row
                  key={l.id}
                  first={i === 0}
                  mark={<Mark icon={l.icon} color={l.color} />}
                  title={t(`materials.libraryItems.${l.id}.title`)}
                  subtitle={t(`materials.libraryItems.${l.id}.body`)}
                  onPress={() => router.push(l.href as Href)}
                />
              ))}
            </Panel>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionTop}>
              <Text variant="heading" style={{ flex: 1 }}>
                {t('materials.create')}
              </Text>
              <Pill text={t('materials.credits', { count: user?.aiCredits ?? 0 })} />
            </View>
            <Panel>
              {CREATE.map((c, i) => (
                <Row
                  key={c.id}
                  first={i === 0}
                  mark={<Mark icon={c.icon} />}
                  title={t(`materials.from.${c.id}.title`)}
                  subtitle={t(`materials.from.${c.id}.body`)}
                  onPress={() => router.push(c.href)}
                />
              ))}
            </Panel>
            <Text variant="small" color={Colors.textMuted}>
              {t('materials.createHint')}
            </Text>
          </View>
        </Column>

        <Column>
          <View style={styles.section}>
            <SectionHeader
              title={t('materials.mine')}
              action={materials.length > 6 ? t('actions.seeAll', { ns: 'common' }) : undefined}
              onAction={() => router.push('/study/library')}
            />
            {materials.length === 0 ? (
              <Empty icon="layers-outline" title={t('materials.empty')} body={t('materials.emptyBody')} />
            ) : (
              <Panel>
                {materials.slice(0, 12).map((m, i) => {
                  const ready = m.status === 'ready';
                  const questions = m.content?.quiz.length ?? 0;
                  return (
                    <Row
                      key={m.id}
                      first={i === 0}
                      mark={<Mark icon={SOURCE_META[m.source.type].icon} color={SOURCE_META[m.source.type].color} />}
                      title={m.title}
                      subtitle={
                        ready
                          ? [
                              ts('card.cards', { count: m.content?.flashcards.length ?? 0 }),
                              ts('card.questions', { count: questions }),
                            ].join(' · ')
                          : m.status === 'failed'
                            ? ts('card.failed')
                            : ts('card.processing')
                      }
                      chevron={false}
                      onPress={() => openMaterial(m)}
                      after={
                        ready ? (
                          <TextButton
                            title={t('materials.assign')}
                            icon="paper-plane-outline"
                            onPress={() =>
                              router.push({
                                pathname: '/assignment/new',
                                params: { materialId: m.id, kind: questions ? 'quiz' : 'reading' },
                              })
                            }
                          />
                        ) : undefined
                      }
                    />
                  );
                })}
              </Panel>
            )}
          </View>
        </Column>
      </Columns>
    </Page>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.sm },
  sectionTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
});
