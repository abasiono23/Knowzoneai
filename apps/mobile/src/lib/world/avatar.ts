import i18n from '../../i18n';

import type { AvatarConfig, ShopItem } from './types';

// The avatar drawing engine lives in avatar-art.ts (pure, platform-free). Re-exported here so the
// rest of the app keeps importing everything avatar-related from '@/lib/world/avatar'.
export {
  backdropOf,
  BACKGROUNDS,
  backgroundOf,
  BG,
  BODY,
  HEAD,
  buildAvatar,
  shade,
  type El,
  type Fill,
  type Grad,
  type Portrait,
} from './avatar-art';

export const SKINS = ['#FFDBB4', '#F1C9A5', '#E8B48A', '#C68642', '#A0612F', '#7B4423', '#5A341F', '#4E2A17'];
export const HAIR_COLORS = ['#1B1B1B', '#3A2A1C', '#4A2C1A', '#8B5A2B', '#D4A15A', '#B5462E', '#7C3AED', '#8D8D94'];
/** Option labels are read through getters, so they follow the current language. */
const option = <T extends string>(group: 'hair' | 'eyes' | 'mouth', id: T) => ({
  id,
  get label() {
    return i18n.t(`world:avatarParts.${group}.${id}` as 'world:avatarParts.hair.short');
  },
});

export const HAIRS: { id: AvatarConfig['hair']; readonly label: string }[] = (
  [
    'short',
    'buzz',
    'fade',
    'waves',
    'afro',
    'hightop',
    'puffs',
    'braids',
    'cornrows',
    'locs',
    'bun',
    'ponytail',
    'long',
  ] as const
).map((id) => option('hair', id));
export const EYES: { id: AvatarConfig['eyes']; readonly label: string }[] = (['round', 'happy', 'wink'] as const).map(
  (id) => option('eyes', id),
);
export const MOUTHS: { id: AvatarConfig['mouth']; readonly label: string }[] = (['smile', 'grin', 'open'] as const).map(
  (id) => option('mouth', id),
);
/** Free outfit colours at creation (muted, like real clothes); patterned outfits are in the shop. */
export const OUTFIT_COLORS = ['#3D4A7A', '#2F6F62', '#8E3B52', '#B9832B', '#4C6FB0', '#23263A'];

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: SKINS[4],
  hair: 'afro',
  hairColor: HAIR_COLORS[0],
  eyes: 'round',
  mouth: 'smile',
  outfit: OUTFIT_COLORS[0],
  background: 'violet',
  name: '',
};

/**
 * Cosmetics only. Coins never buy answers, stars or progress, and there are no random
 * boxes: every item shows its price and what you get.
 */
/** Names (and how to earn earned-only items) are getters, so they follow the current language. */
function item(
  id: string,
  slot: ShopItem['slot'],
  price: number,
  rarity: ShopItem['rarity'],
  earned?: boolean,
): ShopItem {
  const key = (field: 'name' | 'earnedBy') => i18n.t(`world:items.${id}.${field}` as 'world:items.hat-cap.name');
  const out: ShopItem = {
    id,
    slot,
    price,
    rarity,
    get name() {
      return key('name');
    },
  };
  if (earned) Object.defineProperty(out, 'earnedBy', { enumerable: true, get: () => key('earnedBy') });
  return out;
}

export const SHOP: ShopItem[] = [
  // Headwear.
  item('hat-cap', 'hat', 40, 'common'),
  item('hat-capback', 'hat', 40, 'common'),
  item('hat-beanie', 'hat', 45, 'common'),
  item('hat-bucket', 'hat', 50, 'common'),
  item('hat-headphones', 'hat', 60, 'common'),
  item('hat-hijab', 'hat', 0, 'common'),
  item('hat-durag', 'hat', 70, 'rare'),
  item('hat-gele', 'hat', 80, 'rare'),
  item('hat-cowboy', 'hat', 85, 'rare'),
  item('hat-wizard', 'hat', 150, 'epic'),
  item('hat-graduate', 'hat', 0, 'rare', true),
  item('hat-crown', 'hat', 0, 'epic', true),
  // Glasses.
  item('glasses-round', 'glasses', 30, 'common'),
  item('glasses-square', 'glasses', 30, 'common'),
  item('glasses-reading', 'glasses', 35, 'common'),
  item('glasses-goggles', 'glasses', 50, 'common'),
  item('glasses-sport', 'glasses', 60, 'rare'),
  item('glasses-shades', 'glasses', 70, 'rare'),
  item('glasses-sunglasses', 'glasses', 75, 'rare'),
  item('glasses-party', 'glasses', 120, 'epic'),
  // Outfits.
  item('outfit-tshirt', 'outfit', 55, 'common'),
  item('outfit-turtleneck', 'outfit', 55, 'common'),
  item('outfit-labcoat', 'outfit', 60, 'common'),
  item('outfit-hoodie', 'outfit', 60, 'common'),
  item('outfit-overalls', 'outfit', 80, 'rare'),
  item('outfit-ankara', 'outfit', 90, 'rare'),
  item('outfit-dashiki', 'outfit', 90, 'rare'),
  item('outfit-varsity', 'outfit', 95, 'rare'),
  item('outfit-jersey', 'outfit', 100, 'rare'),
  item('outfit-blazer', 'outfit', 100, 'rare'),
  item('outfit-kente', 'outfit', 160, 'epic'),
  item('outfit-astronaut', 'outfit', 0, 'epic', true),
  // Backdrops.
  item('bg-galaxy', 'background', 50, 'common'),
  item('bg-jungle', 'background', 50, 'common'),
  item('bg-ocean', 'background', 50, 'common'),
  item('bg-neon', 'background', 50, 'common'),
  item('bg-chalkboard', 'background', 50, 'common'),
  item('bg-confetti', 'background', 55, 'common'),
  item('bg-city', 'background', 70, 'rare'),
  item('bg-aurora', 'background', 130, 'epic'),
  item('bg-gold', 'background', 0, 'epic', true),
  // Won only from the weekly journey chest (World Quests), one per finished journey.
  item('hat-explorer', 'hat', 0, 'epic', true),
  item('outfit-explorer', 'outfit', 0, 'epic', true),
  item('bg-nebula', 'background', 0, 'epic', true),
  item('bg-savanna', 'background', 0, 'epic', true),
  item('boost-freeze', 'boost', 40, 'common'),
];

export const getItem = (id: string) => SHOP.find((i) => i.id === id);
export const RARITY_COLOR = { common: '#8A8FA8', rare: '#2F55C8', epic: '#B26A00' } as const;
