import type { Ionicons } from '@expo/vector-icons';

/**
 * Knowzone's learning side, as teachers reach it from the teacher app (the Library tab, the sidebar
 * and the dashboard's quick links). Titles are `teacher:materials.libraryItems.<id>.title`.
 */
export const LEARN_LINKS = [
  { id: 'books', icon: 'book', color: '#1F8FE0', href: '/books', quick: true },
  { id: 'videos', icon: 'play-circle', color: '#E0459A', href: '/videos', quick: true },
  { id: 'kora', icon: 'easel', color: '#7C5CFF', href: '/kora', quick: true },
  { id: 'courses', icon: 'school', color: '#0F9F8A', href: '/courses', quick: true },
  { id: 'papers', icon: 'document-text', color: '#D99000', href: '/exams', quick: true },
  { id: 'explore', icon: 'compass', color: '#16A3B8', href: '/explore', quick: false },
  { id: 'tutor', icon: 'sparkles', color: '#0FB5A2', href: '/tutor', quick: false },
  { id: 'games', icon: 'planet', color: '#2FA84D', href: '/play', quick: false },
] as const satisfies readonly {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  href: string;
  quick: boolean;
}[];
