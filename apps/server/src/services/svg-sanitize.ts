/**
 * Sanitises an SVG produced by a language model before it is stored and served to the app.
 *
 * This is the real security guard for the tutor's "Draw it" feature: the SVG comes from model output
 * and is rendered in the app (react-native-svg on phones, an <img>-loaded SVG on web). Browsers don't
 * run scripts in an <img>-loaded SVG and react-native-svg doesn't execute scripts, but we never rely on
 * that — we whitelist a tiny, static subset of SVG and drop everything else.
 *
 * Approach: extract the first <svg>…</svg>, strip dangerous constructs wholesale (comments, DOCTYPE,
 * ENTITY, CDATA, processing instructions, and the full subtrees of script/style/foreignObject and other
 * active elements), then re-tokenise and rebuild the document keeping only allowed elements and a
 * per-element attribute whitelist (no on*, no href/xlink, no javascript:/data: values). Finally we make
 * sure there is a single well-formed root <svg> with a viewBox, cap the size, and reject anything that
 * still looks unsafe. If the result isn't valid SVG we throw, and the caller refunds the credit.
 */

const MAX_BYTES = 100 * 1024;

/** The only elements we keep. Everything else is dropped. */
const ALLOWED_ELEMENTS = new Set([
  'svg',
  'g',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'path',
  'text',
  'tspan',
]);

/** Presentation attributes allowed on any kept element. */
const COMMON_ATTRS = new Set([
  'id',
  'transform',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'stroke-miterlimit',
  'opacity',
  'color',
  'display',
  'visibility',
]);

/** Extra attributes allowed only on specific elements. */
const ELEMENT_ATTRS: Record<string, Set<string>> = {
  svg: new Set(['xmlns', 'viewbox', 'width', 'height', 'preserveaspectratio', 'version']),
  rect: new Set(['x', 'y', 'width', 'height', 'rx', 'ry']),
  circle: new Set(['cx', 'cy', 'r']),
  ellipse: new Set(['cx', 'cy', 'rx', 'ry']),
  line: new Set(['x1', 'y1', 'x2', 'y2']),
  polyline: new Set(['points']),
  polygon: new Set(['points']),
  path: new Set(['d']),
  text: new Set([
    'x',
    'y',
    'dx',
    'dy',
    'text-anchor',
    'dominant-baseline',
    'alignment-baseline',
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'letter-spacing',
    'word-spacing',
    'baseline-shift',
  ]),
  tspan: new Set([
    'x',
    'y',
    'dx',
    'dy',
    'text-anchor',
    'dominant-baseline',
    'alignment-baseline',
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'letter-spacing',
    'word-spacing',
    'baseline-shift',
  ]),
};

/** Elements whose entire subtree is removed before tokenising (active content / external refs). */
const DANGEROUS_BLOCK = ['script', 'style', 'foreignObject', 'iframe', 'image', 'use', 'a', 'animate', 'set', 'switch', 'marker', 'filter', 'mask', 'pattern', 'symbol', 'clipPath', 'textPath', 'linearGradient', 'radialGradient'];

class InvalidSvgError extends Error {}

function escapeText(s: string) {
  return s.replace(/&(?!(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(s: string) {
  return s.replace(/&(?!(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Strips the obviously dangerous constructs, with their content, before we tokenise. */
function stripDangerous(svg: string) {
  let out = svg;
  out = out.replace(/<!--[\s\S]*?-->/g, '');
  out = out.replace(/<!\[CDATA\[[\s\S]*?\]\]>/gi, '');
  out = out.replace(/<\?[\s\S]*?\?>/g, '');
  out = out.replace(/<![^>]*>/g, ''); // DOCTYPE, ENTITY and other declarations
  for (const tag of DANGEROUS_BLOCK) {
    // Whole subtree (open…close), then any self-closing or lone opening tag that is left.
    out = out.replace(new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}\\s*>`, 'gi'), '');
    out = out.replace(new RegExp(`<${tag}\\b[^>]*/?>`, 'gi'), '');
    out = out.replace(new RegExp(`</${tag}\\s*>`, 'gi'), '');
  }
  return out;
}

/** Rebuilds a start/self-closing tag keeping only whitelisted, safe attributes. */
function sanitizeAttributes(name: string, rawAttrs: string) {
  const allowed = ELEMENT_ATTRS[name];
  const kept: string[] = [];
  const attrRe = /([:\w-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(rawAttrs))) {
    const original = m[1]!; // SVG attribute names are case-sensitive (viewBox, preserveAspectRatio) — keep the case.
    const attr = original.toLowerCase();
    const value = m[3] ?? m[4] ?? m[5] ?? '';
    if (attr.startsWith('on')) continue; // event handlers
    if (attr === 'href' || attr === 'src' || attr.startsWith('xlink:')) continue; // external refs
    if (attr.includes(':') && attr !== 'xmlns') continue; // any other namespaced attribute (keeps only plain names + xmlns)
    const lowered = value.toLowerCase();
    if (lowered.includes('javascript:') || lowered.includes('data:') || lowered.includes('url(') || value.includes('<') || value.includes('>')) continue;
    if (COMMON_ATTRS.has(attr) || allowed?.has(attr)) kept.push(`${original}="${escapeAttr(value)}"`);
  }
  return kept.join(' ');
}

/** Scans for the next tag, respecting quoted attribute values so a `>` inside a value doesn't end it. */
function readTag(src: string, lt: number): { end: number; inner: string } | null {
  let i = lt + 1;
  let quote: string | null = null;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return { end: i, inner: src.slice(lt + 1, i) };
    }
  }
  return null;
}

/**
 * Sanitises raw model output into a safe, self-contained SVG string.
 * Throws `InvalidSvgError` if the output can't be made into a single valid <svg>.
 */
export function sanitizeSvg(raw: string): string {
  if (!raw) throw new InvalidSvgError('Empty SVG');
  // Extract the outermost <svg>…</svg>.
  const startMatch = raw.match(/<svg\b/i);
  if (!startMatch || startMatch.index === undefined) throw new InvalidSvgError('No <svg> element');
  const lastClose = raw.toLowerCase().lastIndexOf('</svg>');
  if (lastClose < 0) throw new InvalidSvgError('No closing </svg>');
  let doc = raw.slice(startMatch.index, lastClose + '</svg>'.length);

  doc = stripDangerous(doc);

  const out: string[] = [];
  const stack: string[] = [];
  let drawnElements = 0;
  let svgDepth = 0;
  let i = 0;
  while (i < doc.length) {
    const lt = doc.indexOf('<', i);
    if (lt < 0) {
      const text = doc.slice(i);
      if (text.trim() && stack.length) out.push(escapeText(text));
      break;
    }
    if (lt > i) {
      const text = doc.slice(i, lt);
      if (text.trim() && stack.length) out.push(escapeText(text));
    }
    const tag = readTag(doc, lt);
    if (!tag) throw new InvalidSvgError('Malformed tag');
    i = tag.end + 1;
    let inner = tag.inner.trim();
    if (!inner) continue;

    const closing = inner.startsWith('/');
    if (closing) {
      const name = inner.slice(1).trim().toLowerCase().split(/[\s/>]/)[0]!;
      if (!ALLOWED_ELEMENTS.has(name)) continue;
      // Pop the matching open element; ignore stray/mismatched closers.
      const idx = stack.lastIndexOf(name);
      if (idx < 0) continue;
      // Close any intervening (improperly nested) tags we had kept.
      while (stack.length > idx) {
        const open = stack.pop()!;
        out.push(`</${open}>`);
        if (open === 'svg') svgDepth--;
      }
      continue;
    }

    const selfClosing = inner.endsWith('/');
    if (selfClosing) inner = inner.slice(0, -1).trim();
    const nameMatch = inner.match(/^([:\w-]+)/);
    if (!nameMatch) continue;
    const name = nameMatch[1]!.toLowerCase();
    const rawAttrs = inner.slice(nameMatch[1]!.length);
    if (!ALLOWED_ELEMENTS.has(name)) continue; // drop disallowed element, keep scanning its children

    // Only one root <svg>; nested <svg> are dropped.
    if (name === 'svg' && svgDepth > 0) continue;

    const attrs = sanitizeAttributes(name, rawAttrs);
    const openTag = `<${name}${attrs ? ' ' + attrs : ''}`;
    if (selfClosing) {
      out.push(`${openTag}/>`);
      if (name !== 'svg' && name !== 'g') drawnElements++;
    } else {
      out.push(`${openTag}>`);
      stack.push(name);
      if (name === 'svg') svgDepth++;
      else if (name !== 'g') drawnElements++;
    }
  }

  // Close anything still open (keeps it well-formed).
  while (stack.length) out.push(`</${stack.pop()!}>`);

  let result = out.join('');
  // Must be a single root <svg>.
  if (!/^\s*<svg\b/i.test(result) || !/<\/svg>\s*$/i.test(result)) throw new InvalidSvgError('Not rooted in a single <svg>');
  if (drawnElements === 0) throw new InvalidSvgError('SVG has no drawable content');

  // Ensure the root <svg> carries xmlns + viewBox and is responsive, then paint a white background.
  result = result.replace(/^\s*<svg\b([^>]*)>/i, (_full, attrs: string) => {
    let a = attrs;
    if (!/\bviewbox\s*=/i.test(a)) a += ' viewBox="0 0 800 600"';
    if (!/\bxmlns\s*=/i.test(a)) a += ' xmlns="http://www.w3.org/2000/svg"';
    a = a.replace(/\s+width\s*=\s*("[^"]*"|'[^']*')/i, '').replace(/\s+height\s*=\s*("[^"]*"|'[^']*')/i, '');
    a += ' width="100%" height="100%"';
    return `<svg${a}><rect x="0" y="0" width="100%" height="100%" fill="#ffffff"/>`;
  });

  // Belt and braces: if anything unsafe survived, refuse the whole thing.
  if (/<script|<foreignobject|<!entity|<!doctype|javascript:|\son\w+\s*=|xlink:href|<iframe|<use\b|<image\b/i.test(result))
    throw new InvalidSvgError('Unsafe content survived sanitising');

  if (Buffer.byteLength(result, 'utf8') > MAX_BYTES) throw new InvalidSvgError('SVG too large');
  return result;
}

export { InvalidSvgError };
