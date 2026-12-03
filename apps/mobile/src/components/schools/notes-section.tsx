import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Text } from '@/components/ui';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { useFlipStyle } from '@/i18n/provider';
import {
  READING_ICON,
  type CoursePage,
  type GuideReading,
  type GuideSource,
  type GuideTopic,
  type PracticeQuestion,
  type WrittenQuestion,
} from '@/lib/schools';

import { Notice, Tag } from './ui';

/**
 * Knowzone's notes for a course code: a summary, the key topics and practice questions, with a plain
 * statement of how they were made. Where there are none yet, the tutor is offered instead, with the
 * course's code, title and outline already written into the first question.
 *
 * A study guide (`format: 'guide'`) is the fuller shape: each topic has an explanation, a worked example
 * and key terms, and after the practice come short-answer questions, exam tips, readings and the sources
 * with their licences. The first shape of notes is shown as it always was.
 */
export function NotesSection({ page }: { page: CoursePage }) {
  const { t, i18n } = useTranslation('schools');
  const { course, school, notes } = page;
  const [open, setOpen] = useState<number | null>(0);
  const topics = notes?.topics ?? [];
  // An older server sends no format and no topics: those are the first shape of notes.
  const guide = notes?.format === 'guide' && topics.length > 0;
  const written = (guide && notes?.written) || [];
  const examTips = (guide && notes?.examTips) || [];
  const readings = (guide && notes?.readings) || [];
  const sources = (guide && notes?.sources) || [];

  const ask = () => {
    const outline = course.outline.length ? ` ${t('course.ask.outline', { outline: course.outline.join('; ') })}` : '';
    const q = t('course.ask.question', { code: course.code, title: course.title, school: school.name }) + outline;
    router.push({ pathname: '/tutor/new', params: { q } });
  };

  if (!notes)
    return (
      <Card style={{ gap: Spacing.sm }}>
        <Heading icon="sparkles" title={t('course.notes.title')} />
        <Text variant="bodyStrong">{t('course.notes.none', { code: course.code })}</Text>
        <Text variant="small" color={Colors.textSecondary}>
          {t('course.notes.noneBody')}
        </Text>
        <Button title={t('course.notes.ask', { code: course.code })} icon="chatbubble-ellipses" onPress={ask} />
      </Card>
    );

  return (
    <Card style={{ gap: Spacing.md }}>
      <Heading
        icon="sparkles"
        title={t('course.notes.title')}
        badge={notes.basis === 'title' ? <Tag icon="information-circle-outline" label={t('course.notes.guide.basic')} /> : undefined}
      />
      <Notice kind="info" text={t(notes.checked ? 'course.notes.checked' : 'course.notes.unchecked')} />
      {notes.basis === 'title' && (
        <Text variant="small" color={Colors.textSecondary}>
          {t('course.notes.fromTitle')}
        </Text>
      )}
      {guide && notes.basis && notes.basis !== 'title' && (
        <Text variant="small" color={Colors.textMuted}>
          {t(`course.notes.guide.basis.${BASIS_KEY[notes.basis]}`)}
        </Text>
      )}
      {notes.language === 'en' && !i18n.language.startsWith('en') && (
        <Text variant="small" color={Colors.textSecondary}>
          {t('course.notes.english')}
        </Text>
      )}

      <View style={{ gap: 6 }}>
        <Text variant="label" color={Colors.textSecondary}>
          {t('course.notes.summary').toUpperCase()}
        </Text>
        <Text>{notes.summary}</Text>
      </View>

      <View style={{ gap: Spacing.xs }}>
        <Text variant="label" color={Colors.textSecondary}>
          {t('course.notes.keyTopics').toUpperCase()}
        </Text>
        {(guide ? topics : notes.keyTopics).map((topic, i) => {
          const on = open === i;
          return (
            <View key={topic.title} style={styles.topic}>
              <Pressable
                onPress={() => setOpen(on ? null : i)}
                accessibilityRole="button"
                accessibilityState={{ expanded: on }}
                accessibilityLabel={topic.title}
                style={styles.topicHead}>
                <Text variant="bodyStrong" style={{ flex: 1 }}>
                  {topic.title}
                </Text>
                <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted} />
              </Pressable>
              {on && (
                <View style={styles.topicBody}>
                  {'explanation' in topic ? <TopicBody topic={topic} /> : <Markdown text={topic.notes} />}
                </View>
              )}
            </View>
          );
        })}
      </View>

      {notes.practice.length > 0 && (
        <View style={{ gap: Spacing.sm }}>
          <Text variant="label" color={Colors.textSecondary}>
            {t('course.notes.practice').toUpperCase()}
          </Text>
          {notes.practice.map((q, i) => (
            <Question key={q.q} question={q} n={i + 1} total={notes.practice.length} />
          ))}
        </View>
      )}

      {written.length > 0 && (
        <View style={{ gap: Spacing.sm }}>
          <Text variant="label" color={Colors.textSecondary}>
            {t('course.notes.guide.written').toUpperCase()}
          </Text>
          {written.map((q, i) => (
            <Written key={q.q} question={q} n={i + 1} total={written.length} />
          ))}
        </View>
      )}

      {examTips.length > 0 && (
        <View style={{ gap: Spacing.xs }}>
          <Text variant="label" color={Colors.textSecondary}>
            {t('course.notes.guide.examTips').toUpperCase()}
          </Text>
          {examTips.map((tip) => (
            <View key={tip} style={styles.bullet}>
              <Text color={Colors.primary}>•</Text>
              <Text style={{ flex: 1, fontSize: 15, lineHeight: 22 }}>{inline(tip)}</Text>
            </View>
          ))}
        </View>
      )}

      {readings.length > 0 && (
        <View style={{ gap: Spacing.xs }}>
          <Text variant="label" color={Colors.textSecondary}>
            {t('course.notes.guide.readings').toUpperCase()}
          </Text>
          {readings.map((r) => (
            <Reading key={r.url} reading={r} />
          ))}
        </View>
      )}

      {sources.length > 0 && <Sources sources={sources} licence={notes.licence ?? null} />}

      <Button title={t('course.notes.askMore', { code: course.code })} variant="secondary" icon="chatbubble-ellipses" onPress={ask} />
    </Card>
  );
}

/** The i18n key for what a guide was written from (the course title alone has its own line and badge). */
const BASIS_KEY = { 'outline+open': 'outlineOpen', outline: 'outline', open: 'open' } as const;

const openUrl = (url: string) => Linking.openURL(url).catch(() => {});

export function Heading({ icon, title, badge }: { icon: keyof typeof Ionicons.glyphMap; title: string; badge?: ReactNode }) {
  return (
    <View style={styles.heading}>
      <View style={styles.headingIcon}>
        <Ionicons name={icon} size={18} color={Colors.primary} />
      </View>
      <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </Text>
      {badge}
    </View>
  );
}

/** An open topic of a study guide: the explanation, a worked example set apart from it, and the key terms. */
function TopicBody({ topic }: { topic: GuideTopic }) {
  const { t } = useTranslation('schools');
  const terms = topic.keyTerms ?? [];
  return (
    <View style={{ gap: Spacing.sm }}>
      <Markdown text={topic.explanation} />
      {!!topic.workedExample && (
        <View style={styles.example}>
          <View style={styles.exampleHead}>
            <Ionicons name="bulb" size={16} color={Colors.reward} />
            <Text variant="label" color={Colors.textSecondary} accessibilityRole="header">
              {t('course.notes.guide.workedExample').toUpperCase()}
            </Text>
          </View>
          <Markdown text={topic.workedExample} />
        </View>
      )}
      {terms.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text variant="label" color={Colors.textSecondary} accessibilityRole="header">
            {t('course.notes.guide.keyTerms').toUpperCase()}
          </Text>
          {terms.map((k) => (
            <Text key={k.term} style={{ fontSize: 15, lineHeight: 22 }}>
              <Text style={{ fontFamily: Fonts.bold, fontSize: 15, lineHeight: 22 }}>{k.term}</Text>
              {`: ${k.definition}`}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

/** A short-answer question: the student answers in their head or on paper, then compares with the model answer. */
function Written({ question, n, total }: { question: WrittenQuestion; n: number; total: number }) {
  const { t } = useTranslation('schools');
  const [shown, setShown] = useState(false);
  const label = t(shown ? 'course.notes.guide.hideAnswer' : 'course.notes.guide.showAnswer');
  return (
    <View style={styles.question}>
      <Text variant="small" color={Colors.textMuted}>
        {t('course.notes.question', { n, total })}
      </Text>
      <Text variant="bodyStrong">{question.q}</Text>
      <Pressable
        onPress={() => setShown(!shown)}
        accessibilityRole="button"
        accessibilityState={{ expanded: shown }}
        accessibilityLabel={label}
        style={styles.reveal}>
        <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={18} color={Colors.primaryPressed} />
        <Text color={Colors.primaryPressed} style={{ flexShrink: 1, fontFamily: Fonts.semibold, fontSize: 15, lineHeight: 21 }}>
          {label}
        </Text>
      </Pressable>
      {shown && (
        <View accessibilityLiveRegion="polite" style={styles.model}>
          <Text variant="label" color={Colors.textSecondary}>
            {t('course.notes.guide.modelAnswer').toUpperCase()}
          </Text>
          <Markdown text={question.modelAnswer} />
          {!!question.why && (
            <Text variant="small" color={Colors.textSecondary}>
              {question.why}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

/** Something to read or watch next. It opens where it lives, outside the app. */
function Reading({ reading }: { reading: GuideReading }) {
  const { t } = useTranslation('schools');
  const flip = useFlipStyle();
  // A kind this version doesn't know yet is shown as a book.
  const kind = reading.kind in READING_ICON ? reading.kind : 'book';
  const meta = [
    t(`course.notes.guide.kinds.${kind}`),
    reading.by ? t('course.notes.guide.by', { by: reading.by }) : '',
    reading.licence ?? '',
  ].filter(Boolean);
  return (
    <Pressable
      onPress={() => openUrl(reading.url)}
      accessibilityRole="link"
      accessibilityLabel={[reading.title, ...meta].join(', ')}
      style={({ pressed }) => [styles.reading, pressed && { backgroundColor: Colors.primarySoft }]}>
      <View style={styles.readingIcon}>
        <Ionicons name={READING_ICON[kind]} size={18} color={Colors.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" style={{ fontSize: 15, lineHeight: 21 }}>
          {reading.title}
        </Text>
        <Text variant="small" color={Colors.textSecondary} style={{ fontSize: 13 }}>
          {meta.join(' · ')}
        </Text>
      </View>
      <Ionicons name="open-outline" size={18} color={Colors.textMuted} style={flip} />
    </Pressable>
  );
}

/** What the guide draws on, each with its licence, and the licence the guide itself carries when one requires it. */
function Sources({ sources, licence }: { sources: GuideSource[]; licence: string | null }) {
  const { t } = useTranslation('schools');
  return (
    <View style={{ gap: Spacing.xs }}>
      <Text variant="label" color={Colors.textSecondary}>
        {t('course.notes.guide.sources').toUpperCase()}
      </Text>
      {sources.map((s) => (
        <View key={s.url} style={styles.source}>
          <Pressable
            onPress={() => openUrl(s.url)}
            accessibilityRole="link"
            accessibilityLabel={s.title}
            style={styles.sourceLink}>
            <Text variant="small" color={Colors.primaryPressed} style={{ fontFamily: Fonts.semibold, textDecorationLine: 'underline' }}>
              {s.title}
            </Text>
          </Pressable>
          {!!s.licence && (
            <Text variant="small" color={Colors.textSecondary} style={{ fontSize: 13 }}>
              {t('course.notes.guide.licence', { licence: s.licence })}
            </Text>
          )}
        </View>
      ))}
      {!!licence && (
        <Text variant="small" color={Colors.textSecondary}>
          {t('course.notes.guide.shared', { licence })}
        </Text>
      )}
    </View>
  );
}

/** One practice question. The answer is marked with a tick or a cross and words, not colour alone. */
function Question({ question, n, total }: { question: PracticeQuestion; n: number; total: number }) {
  const { t } = useTranslation('schools');
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const right = picked === question.answer;
  return (
    <View style={styles.question}>
      <Text variant="small" color={Colors.textMuted}>
        {t('course.notes.question', { n, total })}
      </Text>
      <Text variant="bodyStrong">{question.q}</Text>
      <View accessibilityRole="radiogroup" style={{ gap: 6 }}>
        {question.options.map((option, i) => {
          const isAnswer = answered && i === question.answer;
          const isWrongPick = answered && i === picked && !right;
          return (
            <Pressable
              key={option}
              onPress={() => setPicked(i)}
              disabled={answered}
              accessibilityRole="radio"
              accessibilityState={{ selected: picked === i, disabled: answered }}
              accessibilityLabel={isAnswer ? `${option}. ${t('course.notes.correct')}` : isWrongPick ? `${option}. ${t('course.notes.wrong')}` : option}
              style={[styles.option, isAnswer && styles.optionRight, isWrongPick && styles.optionWrong]}>
              <Ionicons
                name={isAnswer ? 'checkmark-circle' : isWrongPick ? 'close-circle' : 'ellipse-outline'}
                size={20}
                color={isAnswer ? Colors.success : isWrongPick ? Colors.danger : Colors.textMuted}
              />
              <Text style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>{option}</Text>
            </Pressable>
          );
        })}
      </View>
      {answered && (
        <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
          <Text variant="bodyStrong" color={right ? Colors.success : Colors.danger}>
            {right ? t('course.notes.correct') : t('course.notes.wrong')}
            {!right && ` · ${t('course.notes.answer', { answer: question.options[question.answer] })}`}
          </Text>
          {!!question.why && (
            <Text variant="small" color={Colors.textSecondary}>
              {question.why}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

/** Bold text between pairs of asterisks. */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <Text key={i} style={{ fontFamily: Fonts.bold }}>
        {part.slice(2, -2)}
      </Text>
    ) : (
      part.replace(/[*_`]/g, '')
    ),
  );
}

/** The little Markdown the notes use: paragraphs, bullet lists, headings and bold. */
function Markdown({ text }: { text: string }) {
  const blocks = text.replace(/\r/g, '').split(/\n{2,}/);
  return (
    <View style={{ gap: Spacing.xs }}>
      {blocks.flatMap((block, b) =>
        block.split('\n').map((line, l) => {
          const key = `${b}-${l}`;
          const bullet = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
          const heading = line.match(/^#{1,6}\s+(.*)$/);
          if (!line.trim()) return null;
          if (heading)
            return (
              <Text key={key} variant="bodyStrong">
                {inline(heading[1]!)}
              </Text>
            );
          if (bullet)
            return (
              <View key={key} style={styles.bullet}>
                <Text color={Colors.primary}>•</Text>
                <Text style={{ flex: 1, fontSize: 15, lineHeight: 22 }}>{inline(bullet[1]!)}</Text>
              </View>
            );
          return (
            <Text key={key} style={{ fontSize: 15, lineHeight: 22 }}>
              {inline(line)}
            </Text>
          );
        }),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  headingIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primarySoft,
  },
  topic: { borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, overflow: 'hidden' },
  topicHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 48, paddingHorizontal: Spacing.sm },
  topicBody: { paddingHorizontal: Spacing.sm, paddingBottom: Spacing.sm },
  question: { gap: Spacing.xs, padding: Spacing.sm, borderRadius: Radius.md, backgroundColor: Colors.surfaceRaised },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 46,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  optionRight: { borderColor: Colors.success, backgroundColor: Colors.successSoft },
  optionWrong: { borderColor: Colors.danger, backgroundColor: Colors.dangerSoft },
  bullet: { flexDirection: 'row', gap: Spacing.xs },
  // The coloured edge is on the side reading starts from, in every language.
  example: {
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.sm,
    borderStartWidth: 3,
    borderStartColor: Colors.reward,
    backgroundColor: Colors.rewardSoft,
  },
  exampleHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reveal: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    minHeight: 46,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
  },
  model: {
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  reading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 60,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  readingIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primarySoft,
  },
  source: { gap: 2 },
  sourceLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
