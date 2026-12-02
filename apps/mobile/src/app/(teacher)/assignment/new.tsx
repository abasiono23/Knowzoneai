import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { TextField } from '@/components/auth/text-field';
import { ChoiceChip, ChipWrap } from '@/components/personalize/choice-chip';
import { ToggleRow } from '@/components/personalize/toggle-row';
import { Choice, Column, Columns, Empty, Page, Panel, Segment, TextArea, TextButton } from '@/components/teacher/ui';
import { Button, ScreenHeader, Text } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { formatNumber } from '@/i18n';
import { errorText } from '@/i18n/errors';
import { showUpgrade } from '@/lib/billing/use-access';
import { useSession } from '@/lib/session';
import { useMaterials } from '@/lib/studio/store';
import {
  ASSIGNMENT_KINDS,
  KIND_ICON,
  teacherApi,
  type AssignmentKind,
  type AssignmentSource,
  type ClassSummary,
  type PaperOption,
} from '@/lib/teacher';

const COUNTS = [5, 10, 15, 20];
const DUE = [1, 3, 7, 14];
/** The end of the day (23:59, the teacher's own time) so many days from now. */
function endOfDayIn(days: number) {
  const due = new Date(Date.now() + days * 86_400_000);
  due.setHours(23, 59, 0, 0);
  return due.toISOString();
}
type QuizSource = 'ai' | 'pack' | 'paper';
type ReadingSource = 'notes' | 'pack' | 'link';

export default function NewAssignmentScreen() {
  const { t } = useTranslation('teacher');
  const { t: te } = useTranslation('exams');
  const params = useLocalSearchParams<{
    classId?: string;
    topic?: string;
    materialId?: string;
    kind?: string;
    /** From "Assign to a class" on a library page: the page's link, or a practice paper's id. */
    link?: string;
    paperId?: string;
  }>();
  const { user } = useSession();
  const { materials } = useMaterials();
  const packs = useMemo(() => materials.filter((m) => m.status === 'ready' && m.content), [materials]);

  const [classes, setClasses] = useState<ClassSummary[] | null>(null);
  const [classId, setClassId] = useState(params.classId ?? '');
  const [kind, setKind] = useState<AssignmentKind>(
    ASSIGNMENT_KINDS.includes(params.kind as AssignmentKind) ? (params.kind as AssignmentKind) : 'quiz',
  );
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState(params.topic ?? '');
  const [quizSource, setQuizSource] = useState<QuizSource>(params.paperId ? 'paper' : params.materialId ? 'pack' : 'ai');
  const [readingSource, setReadingSource] = useState<ReadingSource>(params.link ? 'link' : params.materialId ? 'pack' : 'notes');
  const [materialId, setMaterialId] = useState(params.materialId ?? '');
  const [papers, setPapers] = useState<PaperOption[] | null>(null);
  const [exam, setExam] = useState('');
  const [subject, setSubject] = useState('');
  const [paperId, setPaperId] = useState(params.paperId ?? '');
  const [count, setCount] = useState(10);
  const [notes, setNotes] = useState('');
  const [link, setLink] = useState(params.link ?? '');
  const [instructions, setInstructions] = useState('');
  const [dueDays, setDueDays] = useState(3);
  const [allowRetries, setAllowRetries] = useState(true);
  const [showAnswers, setShowAnswers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    teacherApi
      .classes()
      .then((r) => {
        const live = r.classes.filter((c) => !c.archived);
        setClasses(live);
        setClassId((cur) => cur || live[0]?.id || '');
      })
      .catch(() => setClasses([]));
  }, []);

  // Practice papers are only fetched when the teacher picks that source.
  const wantsPapers = kind === 'quiz' && quizSource === 'paper';
  useEffect(() => {
    if (!wantsPapers || papers) return;
    teacherApi
      .papers()
      .then((r) => {
        setPapers(r.papers);
        // A paper chosen in the library arrives by id: show its exam and subject as picked.
        const chosen = r.papers.find((p) => p.id === params.paperId);
        setExam((cur) => cur || chosen?.exam || r.papers[0]?.exam || '');
        if (chosen) setSubject((cur) => cur || chosen.subject);
      })
      .catch(() => setPapers([]));
  }, [wantsPapers, papers, params.paperId]);

  const exams = [...new Set((papers ?? []).map((p) => p.exam))];
  const subjects = [...new Set((papers ?? []).filter((p) => p.exam === exam).map((p) => p.subject))];
  const paperList = (papers ?? []).filter((p) => p.exam === exam && p.subject === subject);
  const paper = paperList.find((p) => p.id === paperId);
  const pack = packs.find((m) => m.id === materialId);
  const quizPacks = packs.filter((m) => m.content!.quiz.length > 0);
  const examName = (id: string) => te(`exams.${id}.name` as 'exams.jamb.name', { defaultValue: id.toUpperCase() });
  const subjectName = (id: string) => te(`subjects.${id}` as 'subjects.english', { defaultValue: id });
  const paperName = (p: PaperOption) =>
    p.year ? String(p.year) : t('newAssignment.paperNumber', { n: formatNumber(p.number ?? 1) });

  /** What the server is asked to build the work from, or null while something is still missing. */
  const source: AssignmentSource | null =
    kind === 'quiz'
      ? quizSource === 'ai'
        ? topic.trim()
          ? { type: 'ai', count }
          : null
        : quizSource === 'pack'
          ? pack
            ? { type: 'pack', materialId: pack.id, count }
            : null
          : paper && !paper.locked
            ? { type: 'paper', paperId: paper.id, count }
            : null
      : kind === 'reading'
        ? readingSource === 'notes'
          ? notes.trim().length >= 20
            ? { type: 'notes', text: notes.trim() }
            : null
          : readingSource === 'pack'
            ? pack
              ? { type: 'pack', materialId: pack.id }
              : null
            : link.trim()
              ? { type: 'link', link: link.trim() }
              : null
        : link.trim()
          ? { type: 'link', link: link.trim() }
          : null;

  const suggested =
    kind === 'quiz' && quizSource === 'paper' && paper
      ? `${examName(paper.exam)} ${subjectName(paper.subject)}`
      : (kind !== 'quiz' || quizSource === 'pack') && pack
        ? pack.title
        : topic.trim()
          ? t('newAssignment.defaultTitle', { topic: topic.trim() })
          : '';
  const finalTitle = title.trim() || suggested;
  const valid = !!classId && !!source && !!finalTitle;

  const submit = async () => {
    if (!source) return;
    setBusy(true);
    setError(null);
    try {
      const res = await teacherApi.createAssignment({
        classId,
        kind,
        title: finalTitle,
        topic: topic.trim(),
        instructions: instructions.trim(),
        dueAt: endOfDayIn(dueDays),
        allowRetries,
        showAnswers,
        source,
      });
      router.replace(`/assignment/${res.assignment.id}`);
    } catch (e) {
      setError(errorText(e, t('newAssignment.failed')));
      setBusy(false);
    }
  };

  const packPicker = (list: typeof packs, emptyKey: 'noQuizPacks' | 'noPacks') =>
    list.length === 0 ? (
      <Empty icon="layers-outline" title={t(`newAssignment.${emptyKey}`)}>
        <TextButton title={t('newAssignment.makePack')} icon="add" onPress={() => router.push('/study/source')} />
      </Empty>
    ) : (
      <View style={styles.list}>
        {list.slice(0, 8).map((m) => (
          <Choice
            key={m.id}
            icon="layers-outline"
            title={m.title}
            description={t('newAssignment.packMeta', { count: m.content!.quiz.length })}
            selected={materialId === m.id}
            onPress={() => setMaterialId(m.id)}
          />
        ))}
      </View>
    );

  const browse = (label: string, href: Href) => (
    <TextButton key={label} title={label} icon="open-outline" onPress={() => router.push(href)} />
  );

  return (
    <Page>
      <ScreenHeader title={t('newAssignment.title')} />

      {classes?.length === 0 ? (
        <Empty icon="people-outline" title={t('newAssignment.createClassFirst')}>
          <TextButton title={t('classes.create')} icon="add" onPress={() => router.replace('/class/new')} />
        </Empty>
      ) : (
        <Columns>
          <Column flex={3}>
            <View style={styles.block}>
              <Text variant="heading">{t('newAssignment.class')}</Text>
              <ChipWrap>
                {(classes ?? []).map((c) => (
                  <ChoiceChip key={c.id} label={c.name} selected={classId === c.id} onPress={() => setClassId(c.id)} />
                ))}
              </ChipWrap>
            </View>

            <View style={styles.block}>
              <Text variant="heading">{t('newAssignment.kind')}</Text>
              <Segment
                value={kind}
                onChange={setKind}
                options={ASSIGNMENT_KINDS.map((k) => ({ id: k, label: t(`kinds.${k}`), icon: KIND_ICON[k] }))}
              />
            </View>

            {kind === 'quiz' && (
              <View style={styles.block}>
                <Text variant="heading">{t('newAssignment.questionsFrom')}</Text>
                <View style={styles.list}>
                  {(['ai', 'pack', 'paper'] as const).map((s) => (
                    <Choice
                      key={s}
                      icon={s === 'ai' ? 'sparkles-outline' : s === 'pack' ? 'layers-outline' : 'document-text-outline'}
                      title={t(`newAssignment.quizSources.${s}.label`)}
                      description={t(`newAssignment.quizSources.${s}.description`)}
                      selected={quizSource === s}
                      onPress={() => setQuizSource(s)}
                    />
                  ))}
                </View>
                {quizSource === 'ai' && (
                  <>
                    <TextField
                      label={t('newAssignment.topic')}
                      placeholder={t('newAssignment.topicPlaceholder')}
                      value={topic}
                      onChangeText={setTopic}
                      maxLength={200}
                    />
                    <Text variant="small" color={Colors.textSecondary}>
                      {t('newAssignment.aiCost', { count: user?.aiCredits ?? 0 })}
                    </Text>
                  </>
                )}
                {quizSource === 'pack' && packPicker(quizPacks, 'noQuizPacks')}
                {quizSource === 'paper' &&
                  (!papers ? null : papers.length === 0 ? (
                    <Empty icon="document-text-outline" title={t('newAssignment.noPapers')} />
                  ) : (
                    <>
                      <ChipWrap>
                        {exams.map((e) => (
                          <ChoiceChip
                            key={e}
                            label={examName(e)}
                            selected={exam === e}
                            onPress={() => {
                              setExam(e);
                              setSubject('');
                              setPaperId('');
                            }}
                          />
                        ))}
                      </ChipWrap>
                      <ChipWrap>
                        {subjects.map((s) => (
                          <ChoiceChip
                            key={s}
                            label={subjectName(s)}
                            selected={subject === s}
                            onPress={() => {
                              setSubject(s);
                              setPaperId('');
                            }}
                          />
                        ))}
                      </ChipWrap>
                      {!!subject && (
                        <ChipWrap>
                          {paperList.map((p) => (
                            <ChoiceChip
                              key={p.id}
                              label={p.locked ? t('newAssignment.paperLocked', { name: paperName(p) }) : paperName(p)}
                              selected={paperId === p.id}
                              onPress={() => (p.locked ? showUpgrade('papers') : setPaperId(p.id))}
                            />
                          ))}
                        </ChipWrap>
                      )}
                    </>
                  ))}
                <Text variant="heading">{t('newAssignment.questionCount')}</Text>
                <ChipWrap>
                  {COUNTS.map((n) => (
                    <ChoiceChip key={n} label={formatNumber(n)} selected={count === n} onPress={() => setCount(n)} />
                  ))}
                </ChipWrap>
              </View>
            )}

            {kind === 'reading' && (
              <View style={styles.block}>
                <Text variant="heading">{t('newAssignment.readingFrom')}</Text>
                <View style={styles.list}>
                  {(['notes', 'pack', 'link'] as const).map((s) => (
                    <Choice
                      key={s}
                      icon={s === 'notes' ? 'create-outline' : s === 'pack' ? 'layers-outline' : 'library-outline'}
                      title={t(`newAssignment.readingSources.${s}.label`)}
                      description={t(`newAssignment.readingSources.${s}.description`)}
                      selected={readingSource === s}
                      onPress={() => setReadingSource(s)}
                    />
                  ))}
                </View>
                {readingSource === 'notes' && (
                  <TextArea
                    label={t('newAssignment.notesLabel')}
                    placeholder={t('newAssignment.notesPlaceholder')}
                    value={notes}
                    onChangeText={setNotes}
                    maxLength={20000}
                    style={{ minHeight: 180 }}
                  />
                )}
                {readingSource === 'pack' && packPicker(packs, 'noPacks')}
                {readingSource === 'link' && (
                  <>
                    <TextField
                      label={t('newAssignment.linkLabel')}
                      placeholder="app.knowzoneai.com/books/…"
                      value={link}
                      onChangeText={setLink}
                      autoCapitalize="none"
                      hint={t('newAssignment.linkHint')}
                    />
                    <View style={styles.browse}>
                      {browse(t('materials.libraryItems.books.title'), '/books')}
                      {browse(t('materials.libraryItems.courses.title'), '/courses')}
                      {browse(t('materials.libraryItems.papers.title'), '/exams')}
                    </View>
                  </>
                )}
              </View>
            )}

            {(kind === 'video' || kind === 'kora') && (
              <View style={styles.block}>
                <TextField
                  label={t(kind === 'video' ? 'newAssignment.videoLabel' : 'newAssignment.koraLabel')}
                  placeholder={kind === 'video' ? 'youtube.com/watch?v=…' : 'app.knowzoneai.com/kora/…'}
                  value={link}
                  onChangeText={setLink}
                  autoCapitalize="none"
                  hint={t(kind === 'video' ? 'newAssignment.videoHint' : 'newAssignment.koraHint')}
                />
                <View style={styles.browse}>
                  {kind === 'video'
                    ? browse(t('newAssignment.browseVideos'), '/videos')
                    : browse(t('newAssignment.browseKora'), '/kora')}
                </View>
              </View>
            )}
          </Column>

          <Column flex={2}>
            <View style={styles.block}>
              <TextField
                label={t('newAssignment.titleLabel')}
                placeholder={suggested || t('newAssignment.titlePlaceholder')}
                value={title}
                onChangeText={setTitle}
                maxLength={120}
              />
              <TextArea
                label={t('newAssignment.instructions')}
                placeholder={t('newAssignment.instructionsPlaceholder')}
                value={instructions}
                onChangeText={setInstructions}
                maxLength={1000}
                style={{ minHeight: 88 }}
              />
            </View>

            <View style={styles.block}>
              <Text variant="heading">{t('newAssignment.due')}</Text>
              <ChipWrap>
                {DUE.map((d) => (
                  <ChoiceChip
                    key={d}
                    label={
                      d === 1
                        ? t('newAssignment.dueOptions.tomorrow')
                        : d === 7
                          ? t('newAssignment.dueOptions.week')
                          : d === 14
                            ? t('newAssignment.dueOptions.twoWeeks')
                            : t('newAssignment.dueOptions.days', { count: d })
                    }
                    selected={dueDays === d}
                    onPress={() => setDueDays(d)}
                  />
                ))}
              </ChipWrap>
            </View>

            {kind === 'quiz' && (
              <Panel style={{ padding: 14, gap: Spacing.sm }}>
                <ToggleRow
                  icon="refresh"
                  label={t('newAssignment.allowRetries')}
                  description={t('newAssignment.allowRetriesHint')}
                  value={allowRetries}
                  onChange={setAllowRetries}
                />
                <ToggleRow
                  icon="eye"
                  label={t('newAssignment.showAnswers')}
                  description={t('newAssignment.showAnswersHint')}
                  value={showAnswers}
                  onChange={setShowAnswers}
                />
              </Panel>
            )}

            {error && (
              <Text variant="small" color={Colors.danger} accessibilityLiveRegion="polite">
                {error}
              </Text>
            )}
            <Button
              title={t('newAssignment.assign')}
              icon="paper-plane"
              onPress={submit}
              loading={busy}
              disabled={!valid}
            />
            <Text variant="small" color={Colors.textMuted} center>
              {t('newAssignment.notifyHint')}
            </Text>
          </Column>
        </Columns>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm },
  list: { gap: Spacing.xs },
  browse: { flexDirection: 'row', flexWrap: 'wrap' },
});
