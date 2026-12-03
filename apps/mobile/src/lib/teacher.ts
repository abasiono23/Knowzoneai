import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

import i18n from '@/i18n';

import { post, request } from './api';
import { WEB_URL } from './config';
import type { StudyContent } from './studio/types';

/**
 * Classes: the teacher's side (classes, work, reports, announcements) and the student's side
 * (joining, doing the work). Scores are 0–1, or null when there is nothing to average yet.
 */

export type ClassSummary = {
  id: string;
  name: string;
  subject: string;
  level: string;
  joinCode: string;
  color: string;
  archived: boolean;
  studentCount: number;
  avgScore: number | null;
  activeAssignments: number;
  createdAt: string;
};

export type Student = {
  id: string;
  name: string;
  joinedAt: string;
  assigned: number;
  completed: number;
  avgScore: number | null;
  lastActiveAt: string | null;
  weakTopics: string[];
};

export type AssignmentKind = 'quiz' | 'reading' | 'video' | 'kora';
export const ASSIGNMENT_KINDS: AssignmentKind[] = ['quiz', 'reading', 'video', 'kora'];
export const KIND_ICON = {
  quiz: 'help-circle',
  reading: 'book',
  video: 'play-circle',
  kora: 'easel',
} as const;

export type Assignment = {
  id: string;
  classId: string;
  kind: AssignmentKind;
  title: string;
  topic: string;
  instructions: string;
  dueAt: string;
  /** An AI quiz is `preparing` while it's written; students only ever see `ready` work. */
  status: 'preparing' | 'ready' | 'failed';
  source: { type: 'ai' | 'pack' | 'paper' | 'notes' | 'link'; label?: string };
  questionCount: number;
  submitted: number;
  total: number;
  avgScore: number | null;
  allowRetries: boolean;
  showAnswers: boolean;
  createdAt: string;
};

export type Announcement = { id: string; body: string; createdAt: string };
export type TopicStat = { topic: string; right: number; total: number; studentsStruggling: number };

export type ClassDetail = ClassSummary & {
  students: Student[];
  assignments: Assignment[];
  announcements: Announcement[];
  topics: TopicStat[];
};

/** What a reading, video or Kora assignment points at: a page in the app, a YouTube video, or notes. */
export type WorkContent = {
  title?: string;
  href?: string;
  url?: string;
  text?: string;
  summary?: StudyContent['summary'];
  notes?: StudyContent['notes'];
};

export type QuizQuestion = {
  id: string;
  question: string;
  options: string[];
  topic: string;
  passage?: string;
  /** Teachers always get these; students only once they may review. */
  correctIndex?: number;
  explanation?: string;
};

export type AssignmentReport = Assignment & {
  className: string;
  content?: WorkContent;
  questions: (QuizQuestion & { correctIndex: number; correctRate: number | null; picks: number[] })[];
  results: {
    studentId: string;
    name: string;
    score: number | null;
    right: number;
    submittedAt: string | null;
    attempts: number;
    late: boolean;
    answers: (number | null)[];
  }[];
};

export type StudentProgress = {
  student: Omit<Student, 'weakTopics'>;
  class: { id: string; name: string; subject: string };
  results: {
    assignmentId: string;
    title: string;
    kind: AssignmentKind;
    dueAt: string;
    submittedAt: string | null;
    score: number | null;
    attempts: number;
    late: boolean;
  }[];
  topics: { topic: string; wrong: number; total: number }[];
};

export type TeacherOverview = {
  classes: ClassSummary[];
  totals: { students: number; activeAssignments: number; avgScore: number | null; submissionsThisWeek: number };
  needsAttention: { classId: string; className: string; topic: string; studentsStruggling: number }[];
  upcoming: (Assignment & { className: string })[];
};

export type AssignmentSource =
  | { type: 'ai'; count: number }
  | { type: 'pack'; materialId: string; count?: number }
  | { type: 'paper'; paperId: string; count?: number }
  | { type: 'notes'; text: string }
  | { type: 'link'; link: string; label?: string };

export type NewAssignment = {
  classId: string;
  kind: AssignmentKind;
  title: string;
  topic?: string;
  instructions?: string;
  dueAt: string;
  allowRetries?: boolean;
  showAnswers?: boolean;
  source: AssignmentSource;
};

export type PaperOption = {
  id: string;
  exam: string;
  subject: string;
  year: number | null;
  number: number | null;
  questions: number;
  locked: boolean;
};

export const teacherApi = {
  overview: () => request<TeacherOverview>('/teacher/overview'),
  classes: () => request<{ classes: ClassSummary[] }>('/teacher/classes'),
  classDetail: (id: string) => request<{ class: ClassDetail }>(`/teacher/classes/${id}`),
  createClass: (input: { name: string; subject: string; level: string }) =>
    post<{ class: ClassSummary }>('/teacher/classes', input),
  updateClass: (id: string, patch: { name?: string; subject?: string; level?: string; archived?: boolean }) =>
    request<{ class: ClassDetail }>(`/teacher/classes/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  newCode: (id: string) => post<{ joinCode: string }>(`/teacher/classes/${id}/code`),
  removeStudent: (classId: string, studentId: string) =>
    request<{ ok: true }>(`/teacher/classes/${classId}/students/${studentId}`, { method: 'DELETE' }),
  student: (classId: string, studentId: string) =>
    request<StudentProgress>(`/teacher/classes/${classId}/students/${studentId}`),
  exportCsv: (classId: string) => request<{ filename: string; csv: string }>(`/teacher/classes/${classId}/export`),
  announce: (classId: string, body: string) =>
    post<{ announcement: Announcement }>(`/teacher/classes/${classId}/announcements`, { body }),
  deleteAnnouncement: (id: string) => request<{ ok: true }>(`/teacher/announcements/${id}`, { method: 'DELETE' }),
  papers: () => request<{ papers: PaperOption[] }>('/teacher/papers'),
  createAssignment: (input: NewAssignment) => post<{ assignment: Assignment }>('/teacher/assignments', input),
  assignment: (id: string) => request<{ assignment: AssignmentReport }>(`/teacher/assignments/${id}`),
  deleteAssignment: (id: string) => request<{ ok: true }>(`/teacher/assignments/${id}`, { method: 'DELETE' }),
  remind: (id: string) => post<{ reminded: number; waiting: number }>(`/teacher/assignments/${id}/remind`),
};

// ─── Students ─────────────────────────────────────────────────────────────────

export type MyClass = {
  id: string;
  name: string;
  subject: string;
  level: string;
  color: string;
  teacherName: string;
  /** False until Knowzone staff have checked this teacher: shown as "Unverified teacher". */
  teacherVerified?: boolean;
  archived: boolean;
  pending: number;
};

export type ClassWork = {
  id: string;
  classId: string;
  className: string;
  kind: AssignmentKind;
  title: string;
  topic: string;
  dueAt: string;
  questionCount: number;
  done: boolean;
  score: number | null;
  total: number | null;
  late: boolean;
};

export type MyClassDetail = MyClass & { work: ClassWork[]; announcements: Announcement[] };

export type WorkDetail = ClassWork & {
  instructions: string;
  allowRetries: boolean;
  showAnswers: boolean;
  closed: boolean;
  content?: WorkContent;
  questions: QuizQuestion[];
  submission: { answers: (number | null)[]; score: number; total: number; attempts: number; submittedAt: string } | null;
};

export const classesApi = {
  join: (code: string) =>
    post<{ classId: string; className: string; teacherName: string; teacherVerified?: boolean; alreadyJoined: boolean }>('/classes/join', {
      code,
    }),
  mine: () => request<{ classes: MyClass[]; work: ClassWork[] }>('/classes'),
  detail: (id: string) => request<{ class: MyClassDetail }>(`/classes/${id}`),
  leave: (id: string) => post<{ ok: true }>(`/classes/${id}/leave`),
  work: (id: string) => request<{ assignment: WorkDetail }>(`/classes/assignments/${id}`),
  submit: (id: string, answers: (number | null)[] = []) =>
    post<{ assignment: WorkDetail; attempt: { score: number; total: number } }>(`/classes/assignments/${id}/submit`, {
      answers,
    }),
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** The link a teacher shares: it opens the join screen with the code filled in. */
export const joinLink = (code: string) => `${WEB_URL}/join-class?code=${code}`;

export const isPast = (iso: string) => new Date(iso).getTime() < Date.now();

export function relativeDue(iso: string, now = Date.now()) {
  const days = Math.round((new Date(iso).getTime() - now) / 86_400_000);
  if (days < 0) return i18n.t('teacher:due.closedAgo', { count: -days });
  if (days === 0) return i18n.t('teacher:due.today');
  if (days === 1) return i18n.t('teacher:due.tomorrow');
  return i18n.t('teacher:due.inDays', { count: days });
}

/** A class's accent colour as a soft tint for icon chips and bands. */
export const tint = (color: string) => `${color}1F`;

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? '')
    .join('');

/** Saves the CSV: a download in the browser, the share sheet (Files, email, Drive) on a phone. */
export async function saveCsv(filename: string, csv: string) {
  if (Platform.OS === 'web') {
    // The BOM makes Excel read names with accents correctly.
    const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write(csv);
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' });
  else await Share.share({ message: csv });
}
