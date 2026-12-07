import { useAppearance } from '@/lib/appearance';
import { useSession } from '@/lib/session';

/**
 * Kora comes in two looks, drawn from the same pictures so every pose, blink and mouth shape fits both:
 * "dark" (deep brown skin, black braids) and "light" (light skin, brown braids).
 */
export type KoraVariant = 'light' | 'dark';
/**
 * What a person chose in Settings › Appearance. "light" and "dark" are always that Kora. "auto" shares the two
 * across the lesson library (each of Knowzone's lessons has its own fixed Kora, about half each, the same for
 * everyone) and gives the person one Kora of their own for their videos and the tutor.
 */
export type KoraLook = 'auto' | KoraVariant;
export const KORA_LOOKS: readonly KoraLook[] = ['auto', 'light', 'dark'];

/**
 * A fixed, even pick from a name (FNV-1a): the same name always gives the same Kora. The prefix and the bit read
 * were chosen for the evenest share of the lesson library: 110 light and 107 dark of its 217 lessons, and close to
 * half in every group of lessons. Changing either would give lessons a different Kora.
 */
function pick(name: string): KoraVariant {
  const text = 'kora:' + name;
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 13) & 1) === 0 ? 'light' : 'dark';
}

/** The Kora who teaches this lesson under "auto": decided by the lesson alone, so its card and its player always agree. */
export const lessonKoraVariant = (lessonId: string): KoraVariant => pick(lessonId);

/**
 * A person's own Kora under "auto", for what is made for them (their videos, the live tutor): one per person, so
 * she is the same in every video and does not change in the middle of a conversation. Nobody signed in: the original Kora.
 */
export const autoKoraVariant = (userId?: string | null): KoraVariant => (userId ? pick(userId) : 'dark');

/** Which Kora to show: the person's choice if they made one, else the lesson's own, else the person's. */
export const koraVariantFor = (look: KoraLook | undefined, userId?: string | null, lessonId?: string): KoraVariant =>
  look === 'light' || look === 'dark' ? look : lessonId ? lessonKoraVariant(lessonId) : autoKoraVariant(userId);

/**
 * The Kora to show. Two cases:
 *  - one of Knowzone's own lessons (its card, its row, its player): pass the lesson's id. Under "auto" the lesson decides.
 *  - anything made for this person (a video from their notes or textbook, the live tutor): pass nothing. It is the Kora
 *    they chose in Settings, or under "auto" the one picked for them, the same in every video they make.
 */
export function useKoraVariant(lessonId?: string): KoraVariant {
  const { appearance } = useAppearance();
  const { user } = useSession();
  return koraVariantFor(appearance.koraLook, user?.id, lessonId);
}

const CARDS: Record<KoraVariant, number> = {
  dark: require('@/assets/kora/card.webp'),
  light: require('@/assets/kora-light/card.webp'),
};
/** Kora, head and shoulders, with her smile drawn in: the picture on lesson cards. */
export const koraCard = (variant: KoraVariant) => CARDS[variant];
/** The card picture for a lesson: the same Kora its player will show. */
export const useKoraCard = (lessonId: string) => CARDS[useKoraVariant(lessonId)];
