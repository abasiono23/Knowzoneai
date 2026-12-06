/**
 * The avatar art engine: a pure, platform-free description of how a Knowzone World portrait is
 * drawn from an AvatarConfig plus equipped shop items. It returns gradient definitions and a list
 * of simple shape descriptors (circles, ellipses, paths, rects, text).
 *
 * Two renderers consume this single source of truth:
 *   - components/world/avatar.tsx maps the descriptors to react-native-svg (native + web),
 *   - scripts/avatar-preview.mts maps the same descriptors to an SVG string for screenshots,
 * so what we look at in a screenshot is exactly what ships.
 *
 * Nothing here imports React, react-native-svg or i18n, so it stays testable and renderable
 * outside the app.
 */
import type { AvatarConfig } from './types';

/** The shoulders / upper body silhouette, used as the outfit clip. */
export const BODY = 'M10 124 C10 97 32 86 60 86 C88 86 110 97 110 124 Z';
/** The soft head + jaw shape. Eyes sit near y 57, chin near y 84. */
export const HEAD =
  'M37 55 C37 40 46 33 60 33 C74 33 83 40 83 55 C83 67 79 76 71 81 C67 84 63 85 60 85 C57 85 53 84 49 81 C41 76 37 67 37 55 Z';

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour by a flat amount per channel. */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt)));
  return `#${((c(n >> 16) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, '0')}`;
}

/** A fill is either a literal colour string or a reference to a gradient built for this portrait. */
export type Fill = string | { g: string };

export type Grad = {
  id: string;
  kind: 'linear' | 'radial';
  stops: { o: number; c: string; op?: number }[];
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  cx?: number;
  cy?: number;
  r?: number;
  fx?: number;
  fy?: number;
};

export type El =
  | { t: 'rect'; x: number; y: number; w: number; h: number; rx?: number; fill?: Fill; stroke?: Fill; sw?: number; op?: number; clip?: string }
  | { t: 'circle'; cx: number; cy: number; r: number; fill?: Fill; stroke?: Fill; sw?: number; op?: number; clip?: string }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill?: Fill; stroke?: Fill; sw?: number; op?: number; clip?: string }
  | {
      t: 'path';
      d: string;
      fill?: Fill;
      stroke?: Fill;
      sw?: number;
      cap?: 'round' | 'butt';
      join?: 'round' | 'miter';
      op?: number;
      clip?: string;
    }
  | { t: 'text'; x: number; y: number; size: number; fill: string; weight?: string; anchor?: 'start' | 'middle' | 'end'; value: string; op?: number }
  | { t: 'g'; clip?: string; op?: number; children: El[] };

export type Portrait = { defs: Grad[]; els: El[] };

/* ------------------------------------------------------------------ backgrounds */

type BgDeco = 'stars' | 'nebula' | 'neon' | 'aurora' | 'city' | 'chalk' | 'confetti' | 'jungle' | 'rays';
type Bg = { from: string; to: string; backdrop: string; deco?: BgDeco; diag?: boolean };

/** Every portrait background: a two-stop gradient, a flat backdrop tint (for swatches) and optional décor. */
export const BG: Record<string, Bg> = {
  violet: { from: '#7C5CFF', to: '#C3AEFF', backdrop: '#DEDAF6', diag: true },
  teal: { from: '#13A88A', to: '#86EAD8', backdrop: '#CFE9E2', diag: true },
  sunset: { from: '#FF6FA3', to: '#FFC06B', backdrop: '#F5DCD3', diag: true, deco: 'rays' },
  galaxy: { from: '#160C3C', to: '#5A37C9', backdrop: '#2A2F52', deco: 'stars' },
  jungle: { from: '#0F6B43', to: '#86E98F', backdrop: '#D5E7D2', deco: 'jungle' },
  gold: { from: '#CF951F', to: '#FFDC84', backdrop: '#F1E2B8', diag: true, deco: 'rays' },
  ocean: { from: '#1C72D1', to: '#8BDBFF', backdrop: '#D3E3F3', diag: true },
  nebula: { from: '#3A0E6B', to: '#EB6FAD', backdrop: '#E6D6EE', deco: 'nebula' },
  savanna: { from: '#C87B2B', to: '#F9D070', backdrop: '#EFDFC4', diag: true, deco: 'rays' },
  neon: { from: '#0B0E2A', to: '#241352', backdrop: '#1C1838', deco: 'neon' },
  aurora: { from: '#07263D', to: '#0E7E6E', backdrop: '#123A44', deco: 'aurora' },
  city: { from: '#2B3C69', to: '#9CB7E0', backdrop: '#D7DEEE', deco: 'city' },
  chalkboard: { from: '#2F4C3C', to: '#21392E', backdrop: '#23382E', deco: 'chalk' },
  confetti: { from: '#5E3189', to: '#D159A9', backdrop: '#EBD9EE', deco: 'confetti' },
};

const bgKey = (bg: string) => bg.replace(/^bg-/, '');
export const backdropOf = (bg: string) => (BG[bgKey(bg)] ?? BG.violet).backdrop;
export const BACKGROUNDS: Record<string, readonly [string, string]> = Object.fromEntries(
  Object.entries(BG).map(([k, v]) => [k, [v.from, v.to] as const]),
);
export const backgroundOf = (bg: string) => BACKGROUNDS[bgKey(bg)] ?? BACKGROUNDS.violet;

function backgroundEls(bg: Bg, g: (id: string, grad: Omit<Grad, 'id'>) => Fill): El[] {
  const fill = g('bgGrad', {
    kind: 'linear',
    x1: bg.diag ? 0 : 60,
    y1: 0,
    x2: bg.diag ? 120 : 60,
    y2: 120,
    stops: [
      { o: 0, c: bg.from },
      { o: 1, c: bg.to },
    ],
  });
  const els: El[] = [{ t: 'rect', x: 0, y: 0, w: 120, h: 120, fill }];
  switch (bg.deco) {
    case 'stars':
    case 'nebula': {
      const pts: [number, number, number][] = [
        [20, 24, 1.6], [34, 14, 1], [96, 20, 1.8], [104, 40, 1], [16, 70, 1.2],
        [100, 92, 1.5], [78, 10, 1], [46, 20, 0.9], [110, 68, 1.1], [24, 100, 1.3],
      ];
      if (bg.deco === 'nebula')
        els.push({ t: 'ellipse', cx: 40, cy: 44, rx: 44, ry: 30, fill: '#FFFFFF', op: 0.12 });
      pts.forEach(([x, y, r]) => els.push({ t: 'circle', cx: x, cy: y, r, fill: '#FFFFFF', op: 0.9 }));
      break;
    }
    case 'neon': {
      // A retro synth grid fading toward the horizon.
      const line = g('neonLine', {
        kind: 'linear', x1: 0, y1: 60, x2: 0, y2: 120,
        stops: [{ o: 0, c: '#22D3EE', op: 0.1 }, { o: 1, c: '#F472B6', op: 0.8 }],
      });
      for (let i = 0; i <= 6; i++) els.push({ t: 'path', d: `M${i * 20} 72 L${60 + (i - 3) * 60} 120`, stroke: line, sw: 1.4 });
      for (let i = 0; i < 5; i++) els.push({ t: 'path', d: `M0 ${78 + i * 10} L120 ${78 + i * 10}`, stroke: line, sw: 1 });
      els.push({ t: 'circle', cx: 60, cy: 50, r: 26, fill: g('neonSun', { kind: 'linear', x1: 60, y1: 24, x2: 60, y2: 76, stops: [{ o: 0, c: '#FBBF24' }, { o: 1, c: '#F472B6' }] }) });
      break;
    }
    case 'aurora': {
      for (const [d, c, op] of [
        ['M-6 44 C30 22 60 54 126 30 L126 60 C70 80 30 50 -6 72 Z', '#5EEAD4', 0.5],
        ['M-6 60 C34 40 70 70 126 46 L126 80 C66 96 30 70 -6 90 Z', '#A78BFA', 0.45],
      ] as const)
        els.push({ t: 'path', d, fill: c as string, op: op as number });
      [[22, 30, 1.2], [92, 22, 1.4], [64, 16, 1]].forEach(([x, y, r]) =>
        els.push({ t: 'circle', cx: x, cy: y, r, fill: '#FFFFFF', op: 0.8 }),
      );
      break;
    }
    case 'city': {
      const b = '#3A4E80';
      const bars: [number, number, number][] = [[6, 70, 44], [24, 58, 56], [40, 78, 38], [56, 50, 64], [74, 66, 48], [92, 56, 58], [108, 74, 42]];
      bars.forEach(([x, y, h]) => els.push({ t: 'rect', x, y, w: 14, h, fill: b, op: 0.55 }));
      [[28, 64], [60, 56], [78, 72], [96, 62]].forEach(([x, y]) =>
        els.push({ t: 'rect', x, y, w: 3, h: 3, fill: '#FFE08A', op: 0.8 }),
      );
      els.push({ t: 'circle', cx: 92, cy: 30, r: 9, fill: '#FFF3C4', op: 0.85 });
      break;
    }
    case 'chalk': {
      els.push({ t: 'ellipse', cx: 32, cy: 40, rx: 16, ry: 10, stroke: '#FFFFFF', sw: 1.4, op: 0.5 });
      els.push({ t: 'path', d: 'M74 30 L92 30 M83 30 L83 48 M74 52 L92 40', stroke: '#9AE6B4', sw: 1.4, op: 0.6 });
      els.push({ t: 'path', d: 'M20 94 Q40 84 60 94 T100 94', stroke: '#FFFFFF', sw: 1.2, op: 0.4 });
      els.push({ t: 'text', x: 30, y: 44, size: 7, fill: '#FDE68A', value: '42', op: 0.6 });
      break;
    }
    case 'confetti': {
      const cols = ['#FDE047', '#34D399', '#60A5FA', '#FB7185', '#FFFFFF'];
      const pts: [number, number, number][] = [
        [18, 20, 0], [96, 18, 1], [30, 44, 2], [104, 50, 3], [14, 84, 4],
        [100, 90, 0], [70, 12, 1], [50, 26, 2], [112, 72, 3], [24, 64, 4], [84, 100, 1],
      ];
      pts.forEach(([x, y, i]) => els.push({ t: 'rect', x, y, w: 4, h: 4, rx: 1, fill: cols[i], op: 0.9 }));
      break;
    }
    case 'jungle': {
      els.push({ t: 'path', d: 'M-4 120 C10 92 4 76 18 70 C8 86 18 100 20 120 Z', fill: '#0C5A38', op: 0.55 });
      els.push({ t: 'path', d: 'M124 120 C110 90 118 74 104 66 C116 84 104 102 102 120 Z', fill: '#0C5A38', op: 0.55 });
      els.push({ t: 'circle', cx: 96, cy: 22, r: 10, fill: '#FFE9A8', op: 0.7 });
      break;
    }
    case 'rays': {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        els.push({ t: 'path', d: `M60 60 L${60 + Math.cos(ang) * 90} ${60 + Math.sin(ang) * 90}`, stroke: '#FFFFFF', sw: i % 2 ? 6 : 3, op: 0.07 });
      }
      break;
    }
  }
  return els;
}

/* ------------------------------------------------------------------ hair */

function hairBack(a: AvatarConfig, c: string, dk: string): El[] {
  switch (a.hair) {
    case 'afro':
      return [{ t: 'circle', cx: 60, cy: 48, r: 37, fill: c }];
    case 'puffs':
      return [
        { t: 'circle', cx: 29, cy: 34, r: 15, fill: c },
        { t: 'circle', cx: 91, cy: 34, r: 15, fill: c },
        { t: 'circle', cx: 29, cy: 34, r: 15, stroke: dk, sw: 2, op: 0.35 },
        { t: 'circle', cx: 91, cy: 34, r: 15, stroke: dk, sw: 2, op: 0.35 },
      ];
    case 'bun':
      return [{ t: 'circle', cx: 60, cy: 20, r: 13, fill: c }, { t: 'circle', cx: 60, cy: 20, r: 13, stroke: dk, sw: 2, op: 0.3 }];
    case 'braids':
      return [
        { t: 'path', d: 'M33 52 C28 72 28 92 33 104 L43 104 C40 88 40 70 43 54 Z', fill: c },
        { t: 'path', d: 'M87 52 C92 72 92 92 87 104 L77 104 C80 88 80 70 77 54 Z', fill: c },
        ...[38, 82].map((x) => ({ t: 'circle' as const, cx: x, cy: 106, r: 4.5, fill: dk })),
        ...[62, 90].map((y) => ({ t: 'path' as const, d: `M33 ${y} L43 ${y}`, stroke: dk, sw: 1.4, op: 0.4 })),
        ...[62, 90].map((y) => ({ t: 'path' as const, d: `M77 ${y} L87 ${y}`, stroke: dk, sw: 1.4, op: 0.4 })),
      ];
    case 'locs':
      return [30, 38, 46, 74, 82, 90].map((x, i) => ({
        t: 'rect' as const,
        x: x - 4,
        y: 40,
        w: 8,
        h: 48 + (i % 3) * 7,
        rx: 4,
        fill: i % 2 ? c : dk,
      }));
    case 'long':
      return [
        { t: 'path', d: 'M30 50 C22 74 24 100 32 118 L48 118 C42 96 42 72 46 52 Z', fill: c },
        { t: 'path', d: 'M90 50 C98 74 96 100 88 118 L72 118 C78 96 78 72 74 52 Z', fill: c },
        { t: 'path', d: 'M34 58 C30 78 32 98 38 112', stroke: dk, sw: 1.6, op: 0.4 },
        { t: 'path', d: 'M86 58 C90 78 88 98 82 112', stroke: dk, sw: 1.6, op: 0.4 },
      ];
    case 'ponytail':
      return [
        { t: 'path', d: 'M80 40 C100 42 104 66 96 92 C92 104 84 108 82 108 C90 92 90 70 76 56 Z', fill: c },
        { t: 'path', d: 'M84 54 C96 70 96 90 88 104', stroke: dk, sw: 1.6, op: 0.4 },
        { t: 'circle', cx: 80, cy: 44, r: 5, fill: dk },
      ];
    case 'cornrows':
      return [34, 60, 86].map((x) => ({ t: 'circle' as const, cx: x, cy: 46, r: 3.5, fill: dk }));
    default:
      return [];
  }
}

function hairFront(a: AvatarConfig, c: string, dk: string, hi: string): El[] {
  const sheen = (d: string): El => ({ t: 'path', d, stroke: hi, sw: 2.4, op: 0.5, cap: 'round' });
  switch (a.hair) {
    case 'buzz':
      return [
        { t: 'path', d: 'M38 52 C38 39 47 32 60 32 C73 32 82 39 82 52 C78 46 70 43 60 43 C50 43 42 46 38 52 Z', fill: c, op: 0.95 },
      ];
    case 'short':
      return [
        { t: 'path', d: 'M35 56 C34 38 45 29 60 29 C75 29 86 38 85 56 C83 48 80 44 76 42 C71 39 66 38 60 38 C54 38 49 39 44 42 C40 44 37 48 35 56 Z', fill: c },
        sheen('M44 40 C50 35 60 34 68 37'),
      ];
    case 'fade':
      return [
        { t: 'path', d: 'M37 50 C37 32 47 25 60 25 C73 25 83 32 83 50 C78 40 70 36 60 36 C50 36 42 40 37 50 Z', fill: c },
        { t: 'path', d: 'M36 56 C35 50 36 46 38 44 L40 58 Z M84 56 C85 50 84 46 82 44 L80 58 Z', fill: c, op: 0.4 },
        sheen('M48 33 C54 29 66 29 72 33'),
      ];
    case 'waves':
      return [
        { t: 'path', d: 'M37 54 C36 37 46 29 60 29 C74 29 84 37 83 54 C80 45 72 40 60 40 C48 40 40 45 37 54 Z', fill: c },
        ...[46, 52].map((y) => ({ t: 'path' as const, d: `M40 ${y} Q50 ${y - 4} 60 ${y} T80 ${y}`, stroke: dk, sw: 1.3, op: 0.4, cap: 'round' as const })),
        sheen('M45 36 C52 32 64 32 72 36'),
      ];
    case 'hightop':
      return [
        { t: 'rect', x: 38, y: 12, w: 44, h: 26, rx: 8, fill: c },
        { t: 'path', d: 'M37 52 C37 38 45 36 60 36 C75 36 83 38 83 52 C80 44 72 41 60 41 C48 41 40 44 37 52 Z', fill: c },
        sheen('M44 18 L76 18'),
      ];
    case 'afro':
      return [
        { t: 'path', d: 'M34 56 C31 33 44 21 60 21 C76 21 89 33 86 56 C82 43 72 38 60 38 C48 38 38 43 34 56 Z', fill: c },
        sheen('M44 30 C52 24 68 24 76 30'),
      ];
    case 'puffs':
    case 'bun':
      return [
        { t: 'path', d: 'M36 55 C35 37 45 29 60 29 C75 29 85 37 84 55 C81 46 72 41 60 41 C48 41 39 46 36 55 Z', fill: c },
        sheen('M46 35 C52 31 64 31 72 35'),
      ];
    case 'braids':
    case 'cornrows':
      return [
        { t: 'path', d: 'M36 54 C35 37 45 30 60 30 C75 30 85 37 84 54 C81 46 72 42 60 42 C48 42 39 46 36 54 Z', fill: c },
        ...(a.hair === 'cornrows'
          ? [40, 48, 56, 64, 72, 80].map((x) => ({ t: 'path' as const, d: `M${x} 31 C${x - 1} 40 ${x - 1} 46 ${x} 50`, stroke: dk, sw: 1.4, op: 0.45, cap: 'round' as const }))
          : [sheen('M46 36 C52 32 64 32 72 36')]),
      ];
    case 'locs':
      return [
        { t: 'path', d: 'M36 52 C36 36 46 30 60 30 C74 30 84 36 84 52 C80 44 72 40 60 40 C48 40 40 44 36 52 Z', fill: c },
      ];
    case 'long':
      return [
        { t: 'path', d: 'M34 56 C33 36 45 28 60 28 C75 28 87 36 86 56 C84 46 80 42 76 40 C70 37 66 40 60 40 C54 40 50 37 44 40 C40 42 36 46 34 56 Z', fill: c },
        sheen('M44 36 C52 31 66 31 74 36'),
      ];
    case 'ponytail':
      return [
        { t: 'path', d: 'M36 54 C35 37 46 29 60 29 C76 29 84 37 84 52 C80 44 72 40 60 40 C48 40 39 46 36 54 Z', fill: c },
        sheen('M45 35 C52 31 64 31 72 35'),
      ];
    default:
      return [];
  }
}

/* ------------------------------------------------------------------ face */

function faceEls(a: AvatarConfig, skinShadow: string): El[] {
  const dark = '#2B2233';
  const browC = shade(a.hairColor, 6);
  const els: El[] = [];

  // Eyebrows — set the expression.
  els.push(
    { t: 'path', d: 'M45 49.5 Q51 47.5 57 49', stroke: browC, sw: 2.2, op: 0.9, cap: 'round' },
    { t: 'path', d: 'M63 49 Q69 47.5 75 49.5', stroke: browC, sw: 2.2, op: 0.9, cap: 'round' },
  );

  const openEye = (x: number): El[] => [
    { t: 'ellipse', cx: x, cy: 57.5, rx: 3.6, ry: 3, fill: '#FFFFFF' },
    { t: 'circle', cx: x + 0.3, cy: 57.8, r: 2.1, fill: dark },
    { t: 'circle', cx: x + 1.1, cy: 56.8, r: 0.8, fill: '#FFFFFF', op: 0.95 },
  ];
  const happyEye = (x: number): El => ({ t: 'path', d: `M${x - 3.6} 58.5 Q${x} 54.5 ${x + 3.6} 58.5`, stroke: dark, sw: 2, op: 1, cap: 'round' });

  if (a.eyes === 'happy') els.push(happyEye(52), happyEye(68));
  else if (a.eyes === 'wink') els.push(...openEye(52), happyEye(68));
  else els.push(...openEye(52), ...openEye(68));

  // Soft nose.
  els.push({ t: 'path', d: 'M60 60 Q57 65 60.5 66.5', stroke: skinShadow, sw: 1.5, op: 0.55, cap: 'round' });

  // Blush — a hint of life on the cheeks.
  els.push(
    { t: 'ellipse', cx: 46, cy: 65, rx: 4.5, ry: 2.8, fill: '#FF6F91', op: 0.18 },
    { t: 'ellipse', cx: 74, cy: 65, rx: 4.5, ry: 2.8, fill: '#FF6F91', op: 0.18 },
  );

  // Mouth.
  const lip = '#C0506A';
  if (a.mouth === 'grin')
    els.push(
      { t: 'path', d: 'M52 69 Q60 77 68 69 Z', fill: '#7A2E3F' },
      { t: 'path', d: 'M53.5 70 Q60 72.5 66.5 70 L65 70 Q60 71.5 55 70 Z', fill: '#FFFFFF' },
      { t: 'path', d: 'M52 69 Q60 77 68 69', stroke: lip, sw: 1.6, op: 1, cap: 'round' },
    );
  else if (a.mouth === 'open')
    els.push(
      { t: 'ellipse', cx: 60, cy: 71, rx: 4, ry: 3.2, fill: '#7A2E3F' },
      { t: 'ellipse', cx: 60, cy: 72.5, rx: 2.4, ry: 1.6, fill: '#E86A82' },
      { t: 'path', d: 'M56 68.5 Q60 67 64 68.5', stroke: lip, sw: 1.4, op: 0.8, cap: 'round' },
    );
  else els.push({ t: 'path', d: 'M54 69.5 Q60 73.5 66 69.5', stroke: lip, sw: 2.2, op: 1, cap: 'round' });

  return els;
}

/* ------------------------------------------------------------------ outfit */

function outfitEls(a: AvatarConfig, g: (id: string, grad: Omit<Grad, 'id'>) => Fill): El[] {
  const id = a.outfit;
  // A plain-colour top (creation colours) or an unknown value: a simple tee with a collar.
  const plain = (col: string): El[] => {
    const fill = g('topGrad', {
      kind: 'linear', x1: 60, y1: 86, x2: 60, y2: 124,
      stops: [{ o: 0, c: shade(col, 16) }, { o: 1, c: shade(col, -14) }],
    });
    return [
      { t: 'path', d: BODY, fill },
      { t: 'path', d: 'M49 88 Q60 100 71 88', stroke: shade(col, -34), sw: 3, op: 0.9, cap: 'round' },
      { t: 'path', d: 'M51 89 Q60 97 69 89', stroke: shade(col, 28), sw: 1.4, op: 0.6, cap: 'round' },
    ];
  };
  const logoK = (x: number, y: number, col = '#7C5CFF'): El[] => [
    { t: 'circle', cx: x, cy: y, r: 6, fill: '#FFFFFF', op: 0.95 },
    { t: 'text', x, y: y + 3, size: 8, fill: col, weight: 'bold', anchor: 'middle', value: 'K' },
  ];

  switch (id) {
    case 'outfit-ankara':
      return [
        { t: 'g', clip: 'body', children: [
          { t: 'rect', x: 0, y: 84, w: 120, h: 40, fill: '#E85D04' },
          ...[18, 34, 50, 66, 82, 98].flatMap((x, i) =>
            [94, 108, 122].map((y) => ({ t: 'circle' as const, cx: x + (y / 14 % 2) * 8, cy: y, r: 6, fill: (i + y) % 2 ? '#FFC857' : '#0F7C9C' })),
          ),
          ...[18, 50, 82].map((x) => ({ t: 'circle' as const, cx: x, cy: 108, r: 2.6, fill: '#7B1E3A' })),
        ] },
        { t: 'path', d: 'M49 88 Q60 99 71 88', stroke: '#B84703', sw: 3, op: 0.9, cap: 'round' },
      ];
    case 'outfit-labcoat':
      return [
        { t: 'path', d: BODY, fill: g('labGrad', { kind: 'linear', x1: 60, y1: 86, x2: 60, y2: 124, stops: [{ o: 0, c: '#FBFCFF' }, { o: 1, c: '#E4E8F5' }] }) },
        { t: 'path', d: 'M60 88 L52 124 M60 88 L68 124', stroke: '#CED4EA', sw: 2 },
        { t: 'path', d: 'M52 88 L60 104 L68 88 Z', fill: '#4CC9FF' },
        { t: 'rect', x: 74, y: 104, w: 11, h: 8, rx: 1.5, fill: '#7C5CFF' },
        { t: 'path', d: 'M36 112 L40 112', stroke: '#9AA3C4', sw: 1.4 },
      ];
    case 'outfit-jersey':
      return [
        { t: 'g', clip: 'body', children: [
          { t: 'path', d: BODY, fill: g('jerGrad', { kind: 'linear', x1: 60, y1: 86, x2: 60, y2: 124, stops: [{ o: 0, c: '#06A05F' }, { o: 1, c: '#007544' }] }) },
          { t: 'rect', x: 51, y: 86, w: 18, h: 40, fill: '#FFFFFF', op: 0.95 },
          { t: 'text', x: 60, y: 116, size: 15, fill: '#007544', weight: 'bold', anchor: 'middle', value: '10' },
        ] },
        { t: 'path', d: 'M49 88 Q60 98 71 88', stroke: '#FFFFFF', sw: 3, op: 0.9, cap: 'round' },
      ];
    case 'outfit-explorer':
      return [
        { t: 'g', clip: 'body', children: [
          { t: 'path', d: BODY, fill: g('expGrad', { kind: 'linear', x1: 60, y1: 86, x2: 60, y2: 124, stops: [{ o: 0, c: '#D6B172' }, { o: 1, c: '#B8955A' }] }) },
          { t: 'path', d: 'M52 88 L60 100 L68 88 Z', fill: '#E8D3A2' },
          { t: 'rect', x: 40, y: 104, w: 13, h: 10, rx: 2, fill: '#A87E44' },
          { t: 'rect', x: 67, y: 104, w: 13, h: 10, rx: 2, fill: '#A87E44' },
          { t: 'path', d: 'M38 90 L86 126', stroke: '#6B4423', sw: 6 },
        ] },
      ];
    case 'outfit-astronaut':
      return [
        { t: 'path', d: BODY, fill: g('astGrad', { kind: 'linear', x1: 60, y1: 86, x2: 60, y2: 124, stops: [{ o: 0, c: '#F3F5FF' }, { o: 1, c: '#DADFF2' }] }) },
        { t: 'path', d: 'M40 94 Q60 104 80 94', stroke: '#AEB5DC', sw: 4, op: 0.8, cap: 'round' },
        { t: 'circle', cx: 44, cy: 110, r: 5.5, fill: '#FF7A93' },
        { t: 'circle', cx: 55, cy: 112, r: 3.5, fill: '#4CC9FF' },
        { t: 'rect', x: 66, y: 104, w: 14, h: 10, rx: 2, fill: '#2DD4BF' },
        ...logoK(60, 96, '#3B2DBF'),
      ];
    case 'outfit-hoodie':
      return [
        { t: 'g', clip: 'body', children: [
          { t: 'path', d: BODY, fill: g('hooGrad', { kind: 'linear', x1: 60, y1: 86, x2: 60, y2: 124, stops: [{ o: 0, c: '#5566C9' }, { o: 1, c: '#38479C' }] }) },
          { t: 'path', d: 'M40 88 C44 104 76 104 80 88 L80 100 C72 112 48 112 40 100 Z', fill: '#2E3B86' },
          { t: 'rect', x: 44, y: 112, w: 32, h: 12, rx: 3, fill: '#2E3B86', op: 0.6 },
        ] },
        { t: 'path', d: 'M54 90 L54 108 M66 90 L66 108', stroke: '#1F2A66', sw: 1.4, op: 0.5 },
        { t: 'circle', cx: 54, cy: 90, r: 1.6, fill: '#E8EBF7' },
        { t: 'circle', cx: 66, cy: 90, r: 1.6, fill: '#E8EBF7' },
      ];
    case 'outfit-blazer':
      return [
        { t: 'g', clip: 'body', children: [
          { t: 'path', d: BODY, fill: g('blaGrad', { kind: 'linear', x1: 60, y1: 86, x2: 60, y2: 124, stops: [{ o: 0, c: '#39406A' }, { o: 1, c: '#252A4A' }] }) },
          { t: 'path', d: 'M50 86 L60 104 L70 86 Z', fill: '#EEF1FA' },
          { t: 'path', d: 'M54 88 L60 104 L66 88', stroke: '#C1283F', sw: 2.4 },
          { t: 'path', d: 'M44 88 L52 112 L56 90 Z', fill: '#2A2F52' },
          { t: 'path', d: 'M76 88 L68 112 L64 90 Z', fill: '#2A2F52' },
        ] },
        { t: 'circle', cx: 62, cy: 112, r: 1.6, fill: '#C9A94A' },
      ];
    case 'outfit-tshirt':
      return [
        ...plain('#2DB4A0'),
        ...logoK(60, 104),
      ];
    case 'outfit-varsity':
      return [
        { t: 'g', clip: 'body', children: [
          { t: 'path', d: BODY, fill: g('varGrad', { kind: 'linear', x1: 60, y1: 86, x2: 60, y2: 124, stops: [{ o: 0, c: '#C2334F' }, { o: 1, c: '#8E2338' }] }) },
          { t: 'path', d: 'M38 90 L48 124 L54 124 L48 90 Z', fill: '#F4F5FF' },
          { t: 'path', d: 'M82 90 L72 124 L66 124 L72 90 Z', fill: '#F4F5FF' },
          { t: 'path', d: 'M48 88 L60 104 L72 88', stroke: '#F4F5FF', sw: 2.4 },
          { t: 'text', x: 60, y: 114, size: 11, fill: '#FFD34E', weight: 'bold', anchor: 'middle', value: 'K' },
        ] },
      ];
    case 'outfit-turtleneck':
      return [
        { t: 'path', d: BODY, fill: g('turGrad', { kind: 'linear', x1: 60, y1: 86, x2: 60, y2: 124, stops: [{ o: 0, c: '#C36A3A' }, { o: 1, c: '#9C4F28' }] }) },
        { t: 'path', d: 'M50 84 C50 92 70 92 70 84 L70 90 C70 97 50 97 50 90 Z', fill: '#A8562C' },
        { t: 'path', d: 'M40 96 L40 120 M80 96 L80 120', stroke: '#8A4522', sw: 1.4, op: 0.5 },
      ];
    case 'outfit-overalls':
      return [
        ...plain('#F4F6FF'),
        { t: 'g', clip: 'body', children: [
          { t: 'path', d: 'M44 96 L44 124 L76 124 L76 96 C72 102 48 102 44 96 Z', fill: '#3F72B5' },
          { t: 'rect', x: 46, y: 88, w: 5, h: 14, fill: '#3F72B5' },
          { t: 'rect', x: 69, y: 88, w: 5, h: 14, fill: '#3F72B5' },
          { t: 'rect', x: 54, y: 104, w: 12, h: 9, rx: 1.5, fill: '#2F5A94' },
        ] },
        { t: 'circle', cx: 48, cy: 100, r: 1.5, fill: '#FFD34E' },
        { t: 'circle', cx: 72, cy: 100, r: 1.5, fill: '#FFD34E' },
      ];
    case 'outfit-dashiki':
      return [
        { t: 'g', clip: 'body', children: [
          { t: 'path', d: BODY, fill: g('dasGrad', { kind: 'linear', x1: 60, y1: 86, x2: 60, y2: 124, stops: [{ o: 0, c: '#0E8F6E' }, { o: 1, c: '#0A6B52' }] }) },
          { t: 'path', d: 'M44 100 C52 96 68 96 76 100 L76 112 C68 108 52 108 44 112 Z', fill: '#FFC857' },
          { t: 'path', d: 'M48 103 L72 103 M48 108 L72 108', stroke: '#E85D04', sw: 1.2, op: 0.8 },
          { t: 'path', d: 'M54 88 L54 98 M66 88 L66 98', stroke: '#FFC857', sw: 2 },
        ] },
        { t: 'path', d: 'M50 88 Q60 98 70 88', stroke: '#FFC857', sw: 2.4, op: 0.9, cap: 'round' },
      ];
    case 'outfit-kente':
      return [
        { t: 'g', clip: 'body', children: [
          { t: 'rect', x: 0, y: 84, w: 120, h: 42, fill: '#1B7A3A' },
          ...[86, 94, 102, 110, 118].map((y, i) => ({ t: 'rect' as const, x: 0, y, w: 120, h: 5, fill: ['#FFC857', '#C1283F', '#FFC857', '#101418', '#FFC857'][i] })),
          ...[14, 30, 46, 62, 78, 94].flatMap((x) => [84, 100, 116].map((y) => ({ t: 'rect' as const, x, y, w: 6, h: 6, fill: '#101418', op: 0.5 }))),
        ] },
        { t: 'path', d: 'M49 88 Q60 98 71 88', stroke: '#101418', sw: 3, op: 0.7, cap: 'round' },
      ];
    default:
      return plain(/^#/.test(id) ? id : '#3D4A7A');
  }
}

/* ------------------------------------------------------------------ glasses */

// Gradient-fill reference helper for glasses (the gradient itself is registered by build()).
const g0 = (id: string): Fill => ({ g: id });

function glassesEls(id: string | undefined): El[] {
  switch (id) {
    case 'glasses-round':
      return [
        { t: 'circle', cx: 52, cy: 57.5, r: 6.5, stroke: '#2A2233', sw: 2, fill: '#BFE6FF' },
        { t: 'circle', cx: 68, cy: 57.5, r: 6.5, stroke: '#2A2233', sw: 2, fill: '#BFE6FF' },
        { t: 'path', d: 'M58.5 57 L61.5 57', stroke: '#2A2233', sw: 2 },
        { t: 'path', d: 'M50 54 L52 55', stroke: '#FFFFFF', sw: 1.4, op: 0.7 },
      ];
    case 'glasses-square':
      return [
        { t: 'rect', x: 45, y: 53.5, w: 13, h: 9, rx: 2, stroke: '#2A2233', sw: 2, fill: '#C8E8FF' },
        { t: 'rect', x: 62, y: 53.5, w: 13, h: 9, rx: 2, stroke: '#2A2233', sw: 2, fill: '#C8E8FF' },
        { t: 'path', d: 'M58 57 L62 57', stroke: '#2A2233', sw: 2 },
      ];
    case 'glasses-reading':
      return [
        { t: 'rect', x: 45, y: 54, w: 13, h: 8, rx: 4, stroke: '#8A5A2B', sw: 1.8, fill: '#FFFFFF', op: 0.2 },
        { t: 'rect', x: 62, y: 54, w: 13, h: 8, rx: 4, stroke: '#8A5A2B', sw: 1.8, fill: '#FFFFFF', op: 0.2 },
        { t: 'path', d: 'M58 57.5 L62 57.5', stroke: '#8A5A2B', sw: 1.8 },
      ];
    case 'glasses-shades':
      return [
        { t: 'path', d: 'M42 53 L58 53 L56.5 63 Q50 66 44 63 Z', fill: '#1B1530', stroke: '#FFC857', sw: 1.5 },
        { t: 'path', d: 'M62 53 L78 53 L76 63 Q70 66 63.5 63 Z', fill: '#1B1530', stroke: '#FFC857', sw: 1.5 },
        { t: 'path', d: 'M58 54 L62 54', stroke: '#FFC857', sw: 1.6 },
        { t: 'path', d: 'M45 56 L49 56', stroke: '#FFFFFF', sw: 1.5, op: 0.6 },
      ];
    case 'glasses-sunglasses':
      return [
        { t: 'path', d: 'M42 54 L58 54 C58 63 52 65 48 64 C44 63 42 59 42 54 Z', fill: g0('aviGrad'), stroke: '#3A3F55', sw: 1.6 },
        { t: 'path', d: 'M62 54 L78 54 C78 59 76 63 72 64 C68 65 62 63 62 54 Z', fill: g0('aviGrad'), stroke: '#3A3F55', sw: 1.6 },
        { t: 'path', d: 'M58 55 Q60 54 62 55', stroke: '#3A3F55', sw: 1.6 },
        { t: 'path', d: 'M45 56 L49 57', stroke: '#FFFFFF', sw: 1.4, op: 0.5 },
      ];
    case 'glasses-sport':
      return [
        { t: 'path', d: 'M42 53 L78 53 C80 53 80 56 78 57 C70 55 50 55 42 57 C40 56 40 53 42 53 Z', fill: '#111827' },
        { t: 'path', d: 'M43 55 Q60 62 77 55 L77 59 Q60 66 43 59 Z', fill: '#22D3EE', op: 0.8 },
        { t: 'path', d: 'M47 57 L52 58', stroke: '#FFFFFF', sw: 1.4, op: 0.6 },
      ];
    case 'glasses-party':
      return [
        { t: 'path', d: 'M43 58 L50 51 L57 58 L50 64 Z', fill: '#FF4D8D', stroke: '#FFD34E', sw: 1.4 },
        { t: 'path', d: 'M63 58 L70 51 L77 58 L70 64 Z', fill: '#22C3E6', stroke: '#FFD34E', sw: 1.4 },
        { t: 'path', d: 'M57 57 L63 57', stroke: '#FFD34E', sw: 1.6 },
      ];
    case 'glasses-goggles':
      return [
        { t: 'rect', x: 34, y: 54, w: 52, h: 5, fill: '#3B2DBF' },
        { t: 'rect', x: 40, y: 51, w: 17, h: 13, rx: 6, fill: '#86DBFF', stroke: '#E8EBF7', sw: 2.5, op: 0.85 },
        { t: 'rect', x: 63, y: 51, w: 17, h: 13, rx: 6, fill: '#86DBFF', stroke: '#E8EBF7', sw: 2.5, op: 0.85 },
        { t: 'path', d: 'M44 54 L48 54', stroke: '#FFFFFF', sw: 1.4, op: 0.7 },
      ];
    default:
      return [];
  }
}

/* ------------------------------------------------------------------ hats */

function hatEls(id: string | undefined): El[] {
  switch (id) {
    case 'hat-cap':
      return [
        { t: 'path', d: 'M35 44 C35 25 47 18 60 18 C73 18 85 25 85 44 Z', fill: '#FF5A7A' },
        { t: 'path', d: 'M58 42 C72 40 90 40 100 46 L86 48 C77 45 66 45 58 46 Z', fill: '#C2334F' },
        { t: 'path', d: 'M40 40 C40 28 48 24 60 24', stroke: '#FF89A1', sw: 2, op: 0.6, cap: 'round' },
        { t: 'circle', cx: 60, cy: 20, r: 2.6, fill: '#C2334F' },
      ];
    case 'hat-capback':
      return [
        { t: 'path', d: 'M35 44 C35 25 47 18 60 18 C73 18 85 25 85 44 Z', fill: '#2563C9' },
        { t: 'path', d: 'M34 40 C24 41 18 44 16 48 L30 48 C33 45 36 44 38 44 Z', fill: '#1D4FA3' },
        { t: 'rect', x: 56, y: 28, w: 8, h: 6, rx: 1, fill: '#1D4FA3' },
        { t: 'path', d: 'M44 40 C44 30 50 25 60 24', stroke: '#5A90E0', sw: 2, op: 0.6, cap: 'round' },
      ];
    case 'hat-beanie':
      return [
        { t: 'path', d: 'M34 46 C34 26 46 18 60 18 C74 18 86 26 86 46 Z', fill: '#C1283F' },
        { t: 'rect', x: 32, y: 42, w: 56, h: 9, rx: 4, fill: '#9C1E31' },
        { t: 'circle', cx: 60, cy: 16, r: 4, fill: '#F4F5FF' },
        { t: 'path', d: 'M44 24 C44 22 47 21 50 21 M60 20 L60 24 M70 21 C73 21 76 22 76 24', stroke: '#9C1E31', sw: 1.6, op: 0.6, cap: 'round' },
      ];
    case 'hat-bucket':
      return [
        { t: 'path', d: 'M40 42 C40 26 50 20 60 20 C70 20 80 26 80 42 Z', fill: '#2DA36E' },
        { t: 'path', d: 'M30 42 C30 48 90 48 90 42 C90 38 30 38 30 42 Z', fill: '#25885C' },
        { t: 'path', d: 'M44 42 L76 42', stroke: '#1F7049', sw: 1.4, op: 0.6 },
      ];
    case 'hat-gele':
      return [
        { t: 'path', d: 'M30 46 C24 22 40 6 60 10 C82 4 98 22 90 46 C80 36 70 34 60 34 C50 34 40 36 30 46 Z', fill: '#D9467A' },
        { t: 'path', d: 'M36 38 C42 22 54 16 62 20 M50 36 C58 20 72 16 84 26 M70 34 C76 24 84 24 88 32', stroke: '#FFC857', sw: 2.5, op: 1 },
        { t: 'path', d: 'M84 14 C96 6 104 14 98 24 C92 22 88 18 84 14 Z', fill: '#B5306A' },
      ];
    case 'hat-durag':
      return [
        { t: 'path', d: 'M34 48 C34 28 46 20 60 20 C74 20 86 28 86 48 C78 42 70 40 60 40 C50 40 42 42 34 48 Z', fill: '#101418' },
        { t: 'path', d: 'M80 34 C96 36 104 48 100 62 C96 54 86 46 78 44 Z', fill: '#101418' },
        { t: 'path', d: 'M40 40 L80 40', stroke: '#2A2F3A', sw: 1.4, op: 0.8 },
        { t: 'path', d: 'M44 36 C50 32 70 32 76 36', stroke: '#2A2F3A', sw: 1.4, op: 0.6, cap: 'round' },
      ];
    case 'hat-cowboy':
      return [
        { t: 'path', d: 'M26 44 C40 36 80 36 94 44 C84 50 36 50 26 44 Z', fill: '#8A5A2B' },
        { t: 'path', d: 'M40 44 C40 24 48 18 60 18 C72 18 80 24 80 44 C72 40 48 40 40 44 Z', fill: '#A3703A' },
        { t: 'path', d: 'M40 40 L80 40', stroke: '#6B4423', sw: 3 },
        { t: 'circle', cx: 60, cy: 40, r: 2, fill: '#FFD34E' },
      ];
    case 'hat-hijab':
      return [
        { t: 'path', d: 'M30 60 C26 34 42 20 60 20 C78 20 94 34 90 60 C90 48 82 40 72 39 C72 46 48 46 48 39 C38 40 30 48 30 60 Z', fill: '#4C6FB0' },
        { t: 'path', d: 'M30 58 C30 76 34 92 40 104 L52 104 C46 92 44 76 44 60 Z', fill: '#3F5E99' },
        { t: 'path', d: 'M90 58 C90 76 86 92 80 104 L68 104 C74 92 76 76 76 60 Z', fill: '#3F5E99' },
        { t: 'path', d: 'M40 30 C48 24 72 24 80 30', stroke: '#6B8FD0', sw: 1.6, op: 0.6, cap: 'round' },
      ];
    case 'hat-headphones':
      return [
        { t: 'path', d: 'M32 58 C30 28 44 18 60 18 C76 18 90 28 88 58', stroke: '#1A2150', sw: 6, cap: 'round' },
        { t: 'rect', x: 26, y: 52, w: 12, h: 18, rx: 6, fill: '#7C5CFF' },
        { t: 'rect', x: 82, y: 52, w: 12, h: 18, rx: 6, fill: '#7C5CFF' },
        { t: 'rect', x: 28, y: 55, w: 3, h: 12, rx: 1.5, fill: '#B9A9FF', op: 0.8 },
      ];
    case 'hat-graduate':
      return [
        { t: 'path', d: 'M38 34 L60 26 L82 34 L60 42 Z', fill: '#1B1530' },
        { t: 'path', d: 'M24 26 L60 14 L96 26 L60 38 Z', fill: '#262E66' },
        { t: 'path', d: 'M30 26 L60 16 L90 26 L60 36 Z', fill: '#323B80', op: 0.6 },
        { t: 'path', d: 'M88 28 L90 46', stroke: '#FFC857', sw: 2 },
        { t: 'circle', cx: 90, cy: 47, r: 3, fill: '#FFC857' },
      ];
    case 'hat-crown':
      return [
        { t: 'path', d: 'M38 36 L40 14 L50 27 L60 8 L70 27 L80 14 L82 36 Z', fill: '#FFC857', stroke: '#C98A12', sw: 1.5 },
        { t: 'path', d: 'M38 32 L82 32', stroke: '#C98A12', sw: 1.4, op: 0.6 },
        { t: 'circle', cx: 60, cy: 26, r: 3.5, fill: '#FF5A7A' },
        { t: 'circle', cx: 47, cy: 31, r: 2.5, fill: '#4CC9FF' },
        { t: 'circle', cx: 73, cy: 31, r: 2.5, fill: '#2DD4BF' },
      ];
    case 'hat-explorer':
      return [
        { t: 'path', d: 'M24 42 C30 36 90 36 96 42 C92 46 28 46 24 42 Z', fill: '#B8955A' },
        { t: 'path', d: 'M36 40 C36 18 48 12 60 12 C72 12 84 18 84 40 Z', fill: '#D9BC7E' },
        { t: 'path', d: 'M36 34 L84 34 L84 40 L36 40 Z', fill: '#6B4423' },
        { t: 'path', d: 'M48 18 C52 14 58 13 62 14', stroke: '#F2DDA8', sw: 2.5, op: 1, cap: 'round' },
      ];
    case 'hat-wizard':
      return [
        { t: 'path', d: 'M30 42 C46 36 74 36 90 42 L78 46 L42 46 Z', fill: '#3B2DBF' },
        { t: 'path', d: 'M42 44 L64 0 L78 44 Z', fill: '#6A45FF' },
        { t: 'path', d: 'M58 24 L60 19 L62 24 L67 24 L63 27 L64 32 L60 29 L56 32 L57 27 L53 24 Z', fill: '#FFC857' },
        { t: 'circle', cx: 55, cy: 14, r: 1.4, fill: '#FFC857', op: 0.9 },
      ];
    default:
      return [];
  }
}

/* ------------------------------------------------------------------ assemble */

/** Build the full portrait description for a config. `prefix` is unused here but renderers may namespace ids. */
export function buildAvatar(a: AvatarConfig): Portrait {
  const defs: Grad[] = [];
  const g = (id: string, grad: Omit<Grad, 'id'>): Fill => {
    if (!defs.some((d) => d.id === id)) defs.push({ id, ...grad });
    return { g: id };
  };

  const skin = a.skin;
  const skinShadow = shade(skin, -26);
  const skinHi = shade(skin, 16);
  const c = a.hairColor;
  const hairDk = shade(c, -30);
  const hairHi = shade(c, 36);
  const bg = BG[bgKey(a.background)] ?? BG.violet;

  // Aviator-sunglasses lens gradient (registered up front so the glasses builder can reference it).
  g('aviGrad', { kind: 'linear', x1: 60, y1: 52, x2: 60, y2: 66, stops: [{ o: 0, c: '#5A6072' }, { o: 1, c: '#141821' }] });
  const skinFill = g('skinGrad', {
    kind: 'linear', x1: 60, y1: 33, x2: 60, y2: 85,
    stops: [{ o: 0, c: skinHi }, { o: 0.55, c: skin }, { o: 1, c: skinShadow }],
  });

  const els: El[] = [];
  els.push(...backgroundEls(bg, g));
  els.push(...hairBack(a, c, hairDk));

  // Neck.
  els.push({ t: 'path', d: 'M51 72 L51 90 L69 90 L69 72 C69 80 51 80 51 72 Z', fill: shade(skin, -16) });
  els.push({ t: 'path', d: 'M51 73 Q60 80 69 73', stroke: skinShadow, sw: 1.4, op: 0.5 });

  // Outfit / shoulders.
  els.push(...outfitEls(a, g));

  // Ears.
  els.push(
    { t: 'ellipse', cx: 37, cy: 59, rx: 4.5, ry: 6, fill: skin },
    { t: 'ellipse', cx: 83, cy: 59, rx: 4.5, ry: 6, fill: skin },
    { t: 'path', d: 'M37 56 Q34 59 37 62', stroke: skinShadow, sw: 1.2, op: 0.5 },
    { t: 'path', d: 'M83 56 Q86 59 83 62', stroke: skinShadow, sw: 1.2, op: 0.5 },
  );

  // Head.
  els.push({ t: 'path', d: HEAD, fill: skinFill });
  // Soft highlight on the cheek/forehead.
  els.push({ t: 'ellipse', cx: 52, cy: 50, rx: 10, ry: 12, fill: '#FFFFFF', op: 0.08 });

  // Hair in front of the face.
  els.push(...hairFront(a, c, hairDk, hairHi));

  // Face.
  els.push(...faceEls(a, skinShadow));

  // Accessories.
  els.push(...glassesEls(a.glasses));
  els.push(...hatEls(a.hat));

  return { defs, els };
}
