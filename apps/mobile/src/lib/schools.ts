import type { Ionicons } from '@expo/vector-icons';
import { useEffect, useSyncExternalStore } from 'react';

import { post, request } from '@/lib/api';
import { useSession } from '@/lib/session';

/**
 * Schools and course codes: a student finds their school, their programme and each course code, and gets
 * study material for it: Knowzone's notes, free textbooks and videos that fit, the school's own course
 * page, and files students and lecturers have shared. School names, codes and titles are shown as the
 * school writes them, in every language.
 */
export const AWARDS = [
  'certificate',
  'diploma',
  'foundation',
  'bachelor',
  'postgraduate-diploma',
  'master',
  'doctorate',
] as const;
export type Award = (typeof AWARDS)[number];

export type SchoolCard = {
  id: string;
  name: string;
  short: string;
  country: string;
  countryCode: string;
  /** An open or distance university. */
  open: boolean;
  programmes: number;
  courses: number;
  /**
   * The school has agreed that its official course material may be read inside Knowzone (a server
   * setting, off by default). Otherwise the material opens on the school's own site, in the browser.
   */
  inAppMaterial?: boolean;
};
export type SchoolList = {
  schools: SchoolCard[];
  total: number;
  countries: { code: string; name: string; schools: number }[];
};
export type SchoolPage = {
  school: SchoolCard & {
    website: string | null;
    catalogueUrl: string | null;
    updated: string | null;
    source: string | null;
  };
  awards: { award: Award; programmes: { id: string; name: string; faculty: string | null; courses: number }[] }[];
};
export type CourseRow = { code: string; title: string; credits?: number; level?: number; semester?: number };
export type ProgrammePage = {
  school: SchoolCard;
  programme: { id: string; name: string; award: Award; faculty: string | null; url: string | null };
  courses: CourseRow[];
};
export type PracticeQuestion = { q: string; options: string[]; answer: number; why: string };
/** One topic of a study guide. `explanation` and `workedExample` are Markdown. */
export type GuideTopic = {
  title: string;
  explanation: string;
  workedExample?: string | null;
  keyTerms?: { term: string; definition: string }[];
};
/** A short-answer question with a model answer to compare with. */
export type WrittenQuestion = { q: string; modelAnswer: string; why: string };
export type ReadingKind = 'chapter' | 'book' | 'video';
export type GuideReading = { title: string; url: string; kind: ReadingKind; by?: string; licence?: string };
export type GuideSource = { title: string; url: string; licence: string };
export type CourseNotes = {
  /**
   * `guide`: a fuller study guide, read from `topics`, `written`, `examTips`, `readings` and `sources`.
   * `notes` (or absent, from an older server): the first shape, read from `keyTopics`.
   */
  format?: 'guide' | 'notes';
  summary: string;
  /** The first shape's topics. A guide has them too (made from `topics`), but they are shown only for `notes`. */
  keyTopics: { title: string; notes: string }[];
  topics?: GuideTopic[];
  practice: PracticeQuestion[];
  written?: WrittenQuestion[];
  examTips?: string[];
  readings?: GuideReading[];
  sources?: GuideSource[];
  /** Set when the guide itself must carry a licence, e.g. "CC BY-SA 4.0" from a share-alike source. */
  licence?: string | null;
  generated: string | null;
  /** True once a second model has checked the notes. */
  checked: boolean;
  /**
   * What it was written from. `title`: the course title alone (the school lists no outline).
   * `open`: open textbooks that match the course.
   */
  basis?: 'outline+open' | 'outline' | 'open' | 'title';
  language: string;
};
export type MatchedBook = {
  id: string;
  title: string;
  authors: string[];
  cover: string | null;
  free: boolean;
  readUrl: string | null;
  provider: string | null;
  license: string | null;
  shelf: string;
};
export type MatchedVideo = {
  youtubeId: string;
  title: string;
  channel: string;
  seconds: number;
  library: string;
  topic: string;
  where: string;
};
export type CoursePage = {
  school: SchoolCard;
  course: CourseRow & {
    url: string | null;
    /** The official course material on the school's own site. Linked only: never shown inside the app or copied. */
    materialUrl: string | null;
    /** What to call it, e.g. "NOUN e-Courseware". */
    materialSource: string | null;
    outline: string[];
  };
  programmes: { id: string; name: string; award: Award }[];
  notes: CourseNotes | null;
  books: MatchedBook[];
  videos: MatchedVideo[];
};

export const UPLOAD_KINDS = ['notes', 'past-questions', 'handout', 'assignment'] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];
export const REPORT_REASONS = ['copyright', 'wrong-course', 'inappropriate', 'spam', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type CourseUpload = {
  id: string;
  title: string;
  kind: UploadKind;
  fileName: string;
  mimeType: string;
  size: number;
  /** Null once staff have removed the file. */
  url: string | null;
  by: string;
  lecturer: boolean;
  createdAt: number;
  mine: boolean;
  /** I've reported it. */
  reported: boolean;
  /** `held`: waiting for a staff check (only the person who shared it sees it). */
  status: 'live' | 'held' | 'removed';
  heldFor?: string;
};
export type UploadList = { uploads: CourseUpload[]; limits: { maxBytes: number; perDay: number } };

export type MySchool = {
  school: SchoolCard | null;
  programme: { id: string; name: string; award: Award } | null;
  /** A listed school whose name was typed in onboarding. */
  suggestion: SchoolCard | null;
};
export type SchoolSearch = {
  schools: SchoolCard[];
  courses: { school: string; schoolName: string; code: string; title: string }[];
};

const enc = encodeURIComponent;

export const schoolsApi = {
  find: (q: string, country?: string) =>
    request<SchoolList>(`/schools?q=${enc(q)}${country ? `&country=${country}` : ''}`),
  search: (q: string) => request<SchoolSearch>(`/schools/search?q=${enc(q)}`),
  school: (id: string) => request<SchoolPage>(`/schools/${enc(id)}`),
  courses: (id: string, q: string) =>
    request<{ courses: CourseRow[]; total: number }>(`/schools/${enc(id)}/courses?q=${enc(q)}`),
  programme: (id: string, programme: string) =>
    request<ProgrammePage>(`/schools/${enc(id)}/programmes/${enc(programme)}`),
  course: (id: string, code: string) => request<CoursePage>(`/schools/${enc(id)}/courses/${enc(code)}`),
  uploads: (id: string, code: string) => request<UploadList>(`/schools/${enc(id)}/courses/${enc(code)}/uploads`),
  /** A form with `file`, `title`, `kind` and `rights=true`. */
  share: (id: string, code: string, form: FormData) =>
    request<{ upload: CourseUpload }>(`/schools/${enc(id)}/courses/${enc(code)}/uploads`, {
      method: 'POST',
      body: form,
    }),
  report: (uploadId: string, reason: ReportReason, details: string) =>
    post<{ ok: true }>(`/schools/uploads/${enc(uploadId)}/report`, { reason, details }),
  remove: (uploadId: string) => request<{ ok: true }>(`/schools/uploads/${enc(uploadId)}`, { method: 'DELETE' }),
  mine: () => request<MySchool>('/me/school'),
  setMine: (school: string, programme?: string) => post<MySchool>('/me/school', { school, programme }),
  clearMine: () => request<MySchool>('/me/school', { method: 'DELETE' }),
};

// ─── My school, shared by every screen that shows it ──────────────────────────

let mine: MySchool | null = null;
let owner: string | undefined;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const publish = (next: MySchool | null) => {
  mine = next;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const snapshot = () => mine;

function loadMine(userId: string) {
  loading ??= schoolsApi
    .mine()
    // Signed out or switched account while it loaded: not theirs to show.
    .then((m) => (owner === userId ? publish(m) : undefined))
    .catch(() => {
      // Offline: the screens work without it.
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/**
 * The student's saved school and programme (null until loaded, or when it can't be). Saving goes to the
 * account's settings on the server, so it follows them to every device.
 */
export function useMySchool() {
  const userId = useSession().user?.id;
  const shared = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    // Another account signed in: the last one's school isn't theirs.
    if (owner !== userId) {
      owner = userId;
      publish(null);
    }
    if (!mine && userId) loadMine(userId);
  }, [userId]);
  return {
    mine: owner === userId ? shared : null,
    choose: async (school: string, programme?: string) => publish(await schoolsApi.setMine(school, programme)),
    clear: async () => publish(await schoolsApi.clearMine()),
  };
}

// ─── Small helpers the screens share ──────────────────────────────────────────

export const AWARD_ICON: Record<Award, keyof typeof Ionicons.glyphMap> = {
  bachelor: 'school',
  master: 'ribbon',
  'postgraduate-diploma': 'medal',
  doctorate: 'trophy',
  diploma: 'document-text',
  certificate: 'document',
  foundation: 'layers',
};

export const READING_ICON: Record<ReadingKind, keyof typeof Ionicons.glyphMap> = {
  chapter: 'document-text',
  book: 'book',
  video: 'play-circle',
};

export const UPLOAD_ICON: Record<UploadKind, keyof typeof Ionicons.glyphMap> = {
  notes: 'document-text',
  'past-questions': 'help-circle',
  handout: 'newspaper',
  assignment: 'create',
};

/** "2.4 MB", "310 KB". */
export function fileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** What a file is, in two or three letters, from its type. */
export function fileKind(mimeType: string) {
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'IMG';
  if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return 'PPT';
  return 'DOC';
}

/** Courses by level, then by semester, in order; those without a level come last. */
export function byLevel(courses: CourseRow[]) {
  const levels = [...new Set(courses.map((c) => c.level ?? 0))].sort((a, b) => (a || 1e9) - (b || 1e9));
  return levels.map((level) => {
    const inLevel = courses.filter((c) => (c.level ?? 0) === level);
    const semesters = [...new Set(inLevel.map((c) => c.semester ?? 0))].sort((a, b) => (a || 1e9) - (b || 1e9));
    return {
      level,
      semesters: semesters.map((semester) => ({
        semester,
        courses: inLevel.filter((c) => (c.semester ?? 0) === semester),
      })),
    };
  });
}

export const schoolHref = (id: string) => `/schools/${enc(id)}`;
export const programmeHref = (id: string, programme: string) => `/schools/${enc(id)}/programme/${enc(programme)}`;
export const courseHref = (id: string, code: string) => `/schools/${enc(id)}/course/${enc(code)}`;
export const materialHref = (id: string, code: string) => `/schools/${enc(id)}/material/${enc(code)}`;
