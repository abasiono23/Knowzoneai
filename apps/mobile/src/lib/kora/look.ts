import { useAppearance } from '@/lib/appearance';
import { useSession } from '@/lib/session';

/**
 * Kora comes in two looks, drawn from the same pictures so every pose, blink and mouth shape fits both:
 * "dark" (deep brown skin, black braids) and "light" (light skin, brown braids).
 */
export type KoraVariant = 'light' | 'dark';
/** What a person chose in Settings › Appearance. "auto" gives each person one of the two, and keeps it. */
export type KoraLook = 'auto' | KoraVariant;
export const KORA_LOOKS: readonly KoraLook[] = ['auto', 'light', 'dark'];

/** The look "auto" gives this person: decided by their id, so it never changes and the two are shared about evenly. */
export function autoKoraVariant(userId?: string | null): KoraVariant {
  // Nobody signed in: the original Kora.
  if (!userId) return 'dark';
  let h = 2166136261;
  for (let i = 0; i < userId.length; i++) h = Math.imul(h ^ userId.charCodeAt(i), 16777619);
  return (h >>> 0) % 2 === 0 ? 'light' : 'dark';
}

export const koraVariantFor = (look: KoraLook | undefined, userId?: string | null): KoraVariant =>
  look === 'light' || look === 'dark' ? look : autoKoraVariant(userId);

/** The Kora this person sees everywhere in the app. */
export function useKoraVariant(): KoraVariant {
  const { appearance } = useAppearance();
  const { user } = useSession();
  return koraVariantFor(appearance.koraLook, user?.id);
}

const CARDS: Record<KoraVariant, number> = {
  dark: require('@/assets/kora/card.webp'),
  light: require('@/assets/kora-light/card.webp'),
};
/** Kora, head and shoulders, with her smile drawn in: the picture on lesson cards. */
export const koraCard = (variant: KoraVariant) => CARDS[variant];
export const useKoraCard = () => CARDS[useKoraVariant()];
