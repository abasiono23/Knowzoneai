import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Text } from '@/components/ui';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import type { CoursePage, PracticeQuestion } from '@/lib/schools';

import { Notice } from './ui';

/**
 * Knowzone's notes for a course code: a summary, the key topics and practice questions, with a plain
 * statement of how they were made. Where there are none yet, the tutor is offered instead, with the
 * course's code, title and outline already written into the first question.
 */
export function NotesSection({ page }: { page: CoursePage }) {
  const { t, i18n } = useTranslation('schools');
  const { course, school, notes } = page;
  const [open, setOpen] = useState<number | null>(0);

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
      <Heading icon="sparkles" title={t('course.notes.title')} />
      <Notice kind="info" text={t(notes.checked ? 'course.notes.checked' : 'course.notes.unchecked')} />
      {notes.basis === 'title' && (
        <Text variant="small" color={Colors.textSecondary}>
          {t('course.notes.fromTitle')}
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
        {notes.keyTopics.map((topic, i) => {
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
                  <Markdown text={topic.notes} />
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

      <Button title={t('course.notes.askMore', { code: course.code })} variant="secondary" icon="chatbubble-ellipses" onPress={ask} />
    </Card>
  );
}

export function Heading({ icon, title }: { icon: keyof typeof Ionicons.glyphMap; title: string }) {
  return (
    <View style={styles.heading}>
      <View style={styles.headingIcon}>
        <Ionicons name={icon} size={18} color={Colors.primary} />
      </View>
      <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </Text>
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
});
