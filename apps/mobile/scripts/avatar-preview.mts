/**
 * Renders avatars from the SAME art engine the app uses (lib/world/avatar-art) into static SVG,
 * so a screenshot is exactly what ships. Writes HTML galleries, then (if Chrome is found) captures
 * PNGs at 390px width for review.
 *
 *   npx tsx scripts/avatar-preview.mts
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { BODY, buildAvatar, HEAD, type El, type Fill } from '../src/lib/world/avatar-art.ts';
import type { AvatarConfig } from '../src/lib/world/types.ts';

const OUT = 'C:/Users/USER/Downloads/knowzone-avatar';
mkdirSync(OUT, { recursive: true });

const paint = (f: Fill | undefined, pfx: string) =>
  f === undefined ? undefined : typeof f === 'string' ? f : `url(#${pfx}${f.g})`;

function attrs(o: Record<string, string | number | undefined>) {
  return Object.entries(o)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}="${v}"`)
    .join(' ');
}

function elSvg(el: El, pfx: string): string {
  const clip = 'clip' in el && el.clip ? `url(#${pfx}${el.clip})` : undefined;
  const c = (e: Extract<El, { fill?: Fill }>) =>
    attrs({
      fill: paint(e.fill, pfx) ?? 'none',
      stroke: paint(e.stroke, pfx),
      'stroke-width': e.sw,
      opacity: e.op,
      'clip-path': clip,
    });
  switch (el.t) {
    case 'rect':
      return `<rect ${attrs({ x: el.x, y: el.y, width: el.w, height: el.h, rx: el.rx, ry: el.rx })} ${c(el)}/>`;
    case 'circle':
      return `<circle ${attrs({ cx: el.cx, cy: el.cy, r: el.r })} ${c(el)}/>`;
    case 'ellipse':
      return `<ellipse ${attrs({ cx: el.cx, cy: el.cy, rx: el.rx, ry: el.ry })} ${c(el)}/>`;
    case 'path':
      return `<path d="${el.d}" stroke-linecap="${el.cap ?? 'round'}" stroke-linejoin="${el.join ?? 'round'}" ${c(el)}/>`;
    case 'text':
      return `<text ${attrs({ x: el.x, y: el.y, 'font-size': el.size, fill: el.fill, 'font-weight': el.weight, 'text-anchor': el.anchor ?? 'middle', opacity: el.op, 'font-family': 'Arial, sans-serif' })}>${el.value}</text>`;
    case 'g':
      return `<g ${attrs({ opacity: el.op, 'clip-path': el.clip ? `url(#${pfx}${el.clip})` : undefined })}>${el.children.map((x) => elSvg(x, pfx)).join('')}</g>`;
  }
}

let n = 0;
function svg(config: AvatarConfig, size: number, ring?: string): string {
  const pfx = `a${n++}`;
  const { defs, els } = buildAvatar(config);
  const gradSvg = defs
    .map((d) => {
      const stops = d.stops.map((s) => `<stop offset="${s.o}" stop-color="${s.c}" stop-opacity="${s.op ?? 1}"/>`).join('');
      return d.kind === 'radial'
        ? `<radialGradient id="${pfx}${d.id}" gradientUnits="userSpaceOnUse" ${attrs({ cx: d.cx, cy: d.cy, r: d.r, fx: d.fx, fy: d.fy })}>${stops}</radialGradient>`
        : `<linearGradient id="${pfx}${d.id}" gradientUnits="userSpaceOnUse" ${attrs({ x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 })}>${stops}</linearGradient>`;
    })
    .join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <clipPath id="${pfx}clip"><circle cx="60" cy="60" r="60"/></clipPath>
      <clipPath id="${pfx}body"><path d="${BODY}"/></clipPath>
      <clipPath id="${pfx}head"><path d="${HEAD}"/></clipPath>
      ${gradSvg}
    </defs>
    <g clip-path="url(#${pfx}clip)">${els.map((e) => elSvg(e, pfx)).join('')}</g>
    ${ring ? `<circle cx="60" cy="60" r="58.5" stroke="${ring}" stroke-width="3" fill="none"/>` : ''}
  </svg>`;
}

const base: AvatarConfig = {
  skin: '#A0612F', hair: 'afro', hairColor: '#1B1B1B', eyes: 'round', mouth: 'smile',
  outfit: '#3D4A7A', background: 'violet', name: 'Ada',
};

const HAIRS = ['short', 'buzz', 'fade', 'waves', 'afro', 'hightop', 'puffs', 'braids', 'cornrows', 'locs', 'bun', 'ponytail', 'long'] as const;
const HATS = ['hat-cap', 'hat-capback', 'hat-beanie', 'hat-bucket', 'hat-headphones', 'hat-hijab', 'hat-durag', 'hat-gele', 'hat-cowboy', 'hat-wizard', 'hat-graduate', 'hat-crown', 'hat-explorer'];
const GLASSES = ['glasses-round', 'glasses-square', 'glasses-reading', 'glasses-goggles', 'glasses-sport', 'glasses-shades', 'glasses-sunglasses', 'glasses-party'];
const OUTFITS = ['outfit-tshirt', 'outfit-turtleneck', 'outfit-labcoat', 'outfit-hoodie', 'outfit-overalls', 'outfit-ankara', 'outfit-dashiki', 'outfit-varsity', 'outfit-jersey', 'outfit-blazer', 'outfit-kente', 'outfit-astronaut', 'outfit-explorer'];
const BGS = ['violet', 'teal', 'sunset', 'galaxy', 'jungle', 'gold', 'ocean', 'nebula', 'savanna', 'neon', 'aurora', 'city', 'chalkboard', 'confetti'];

const page = (title: string, body: string, bg = '#F4F2FB') =>
  `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box} body{margin:0;background:${bg};font-family:Arial,sans-serif;color:#1b1530}
  .wrap{width:390px;margin:0 auto;padding:16px}
  h1{font-size:18px;margin:8px 0} h2{font-size:13px;margin:16px 0 8px;color:#555}
  .grid{display:flex;flex-wrap:wrap;gap:10px}
  .cell{display:flex;flex-direction:column;align-items:center;gap:4px;width:84px;background:#fff;border:1.5px solid #e7e4f0;border-radius:14px;padding:10px;overflow:hidden}
  .cap{font-size:10px;color:#333;text-align:center}
  .row{display:flex;gap:10px;flex-wrap:wrap}
  </style></head><body><div class="wrap">${body}</div></body></html>`;

const cell = (label: string, inner: string) => `<div class="cell">${inner}<div class="cap">${label}</div></div>`;

// 1. Default avatar, large, as in the editor.
writeFileSync(
  resolve(OUT, 'default.html'),
  page('Default', `<h1>Default avatar (editor view)</h1><div class="row" style="justify-content:center">
    <div style="text-align:center">${svg(base, 200)}<div class="cap">Default (afro, brown skin)</div></div>
  </div>
  <h2>At the sizes used around the app</h2>
  <div class="row" style="align-items:flex-end">
    ${[132, 96, 72, 48, 40].map((s) => `<div style="text-align:center">${svg(base, s)}<div class="cap">${s}px</div></div>`).join('')}
  </div>`),
);

// 2. Dressed up with new items.
const looks: [string, Partial<AvatarConfig>][] = [
  ['Scholar', { skin: '#E8B48A', hair: 'short', hairColor: '#3A2A1C', glasses: 'glasses-square', hat: 'hat-graduate', outfit: 'outfit-blazer', background: 'gold', eyes: 'happy' }],
  ['Baller', { skin: '#7B4423', hair: 'fade', glasses: 'glasses-sport', hat: 'hat-capback', outfit: 'outfit-jersey', background: 'city', mouth: 'grin' }],
  ['Party', { skin: '#C68642', hair: 'afro', glasses: 'glasses-party', hat: 'hat-crown', outfit: 'outfit-varsity', background: 'confetti', mouth: 'open' }],
  ['Culture', { skin: '#5A341F', hair: 'braids', hat: 'hat-gele', outfit: 'outfit-dashiki', background: 'savanna', eyes: 'happy' }],
  ['Astro', { skin: '#FFDBB4', hair: 'ponytail', hairColor: '#8B5A2B', glasses: 'glasses-goggles', outfit: 'outfit-astronaut', background: 'galaxy' }],
  ['Cozy', { skin: '#F1C9A5', hair: 'long', hairColor: '#4A2C1A', hat: 'hat-beanie', outfit: 'outfit-hoodie', background: 'aurora', glasses: 'glasses-reading' }],
  ['Modest', { skin: '#C68642', hair: 'bun', hat: 'hat-hijab', outfit: 'outfit-turtleneck', background: 'teal', eyes: 'happy' }],
  ['Cowpoke', { skin: '#A0612F', hair: 'waves', hat: 'hat-cowboy', glasses: 'glasses-sunglasses', outfit: 'outfit-overalls', background: 'sunset' }],
];
writeFileSync(
  resolve(OUT, 'equipped.html'),
  page('Dressed up', `<h1>Avatars wearing new shop items</h1>
  <div class="row" style="justify-content:center">${svg({ ...base, ...looks[0][1] } as AvatarConfig, 200)}</div>
  <h2>More combinations (hat + glasses + outfit + backdrop)</h2>
  <div class="grid">${looks.map(([name, l]) => cell(name, svg({ ...base, ...l } as AvatarConfig, 84))).join('')}</div>`),
);

// 3. Shop grid: one of each new item on the base character.
const shopRow = (title: string, ids: string[], key: 'hat' | 'glasses' | 'outfit' | 'background') =>
  `<h2>${title}</h2><div class="grid">${ids
    .map((id) => cell(id.replace(/^[a-z]+-/, ''), svg({ ...base, [key]: id } as AvatarConfig, 72)))
    .join('')}</div>`;
writeFileSync(
  resolve(OUT, 'shop.html'),
  page(
    'Shop',
    `<h1>Cosmetics shop grid</h1>
    ${shopRow('Hats & headwear', HATS, 'hat')}
    ${shopRow('Glasses', GLASSES, 'glasses')}
    ${shopRow('Outfits', OUTFITS, 'outfit')}
    ${shopRow('Backdrops', BGS.map((b) => `bg-${b}`), 'background')}`,
  ),
);

// 4. Diversity: skin tones x a few hairstyles.
const SKINS = ['#FFDBB4', '#F1C9A5', '#E8B48A', '#C68642', '#A0612F', '#7B4423', '#5A341F', '#4E2A17'];
writeFileSync(
  resolve(OUT, 'diversity.html'),
  page(
    'Diversity',
    `<h1>Diversity: skin tones & hairstyles</h1>
    <h2>Eight skin tones (afro)</h2>
    <div class="grid">${SKINS.map((s) => cell('', svg({ ...base, skin: s } as AvatarConfig, 72))).join('')}</div>
    <h2>Every hairstyle</h2>
    <div class="grid">${HAIRS.map((h, i) =>
      cell(h, svg({ ...base, hair: h, skin: SKINS[i % SKINS.length], hairColor: ['#1B1B1B', '#4A2C1A', '#8B5A2B', '#B5462E'][i % 4] } as AvatarConfig, 72)),
    ).join('')}</div>
    <h2>Expressions</h2>
    <div class="grid">${(['round', 'happy', 'wink'] as const).flatMap((e) =>
      (['smile', 'grin', 'open'] as const).map((m) => cell(`${e}/${m}`, svg({ ...base, eyes: e, mouth: m } as AvatarConfig, 64))),
    ).join('')}</div>`,
  ),
);

console.log('Wrote HTML to', OUT);

// Screenshot with headless Chrome if present.
const chromes = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];
const chrome = chromes.find((p) => existsSync(p));
if (!chrome) {
  console.log('No Chrome/Edge found; open the HTML files manually.');
} else {
  for (const [name, h] of [['default', 980], ['equipped', 820], ['shop', 1500], ['diversity', 1100]] as const) {
    const file = resolve(OUT, `${name}.html`);
    try {
      execFileSync(chrome, [
        '--headless',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=2',
        `--window-size=390,${h}`,
        `--screenshot=${resolve(OUT, `${name}.png`)}`,
        `file://${file}`,
      ], { stdio: 'ignore' });
      console.log('Shot', name);
    } catch (e) {
      console.log('Screenshot failed for', name, (e as Error).message);
    }
  }
}
