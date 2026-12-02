import { config } from '../config.js';

/**
 * "Where to buy" links for prescribed (paid) textbooks, through the shops' affiliate programmes, so
 * Knowzone earns a commission and the student pays the usual price:
 * - Amazon Associates: a search on the Amazon store for the student's country, with that store's
 *   tracking tag (AMAZON_ASSOCIATE_TAGS). Each store is its own programme with its own tag.
 * - Jumia (Nigeria, Ghana, Kenya, where Amazon barely delivers): a search on the country's Jumia,
 *   wrapped in the affiliate link from the Jumia KOL dashboard (JUMIA_LINK_TEMPLATE).
 *
 * A shop without a tag gets no link at all: an untagged link earns nothing, and a made-up tag would
 * break the programmes' rules. With nothing configured the app keeps saying "Available soon".
 */
export type BuyLink = { store: 'amazon' | 'jumia'; url: string; label: string };
export type BuyBook = { title: string; authors?: string[]; isbn?: string | null; free: boolean };
export type BuyConfig = { amazonTags: string; jumiaTemplate: string };

/** Amazon stores with an Associates programme, by what follows "amazon." in the address. */
const AMAZON_STORES = new Set([
  'com',
  'co.uk',
  'ca',
  'in',
  'de',
  'fr',
  'es',
  'it',
  'nl',
  'se',
  'pl',
  'com.be',
  'ie',
  'com.au',
  'co.jp',
  'sg',
  'ae',
  'sa',
  'eg',
  'com.tr',
  'com.br',
  'com.mx',
]);

/** The stores to try for a country, best first. Everyone else (and anyone whose store has no tag) gets amazon.com. */
const AMAZON_BY_COUNTRY: Record<string, string[]> = {
  US: ['com'],
  GB: ['co.uk'],
  IE: ['ie', 'co.uk'],
  CA: ['ca'],
  IN: ['in'],
  DE: ['de'],
  AT: ['de'],
  CH: ['de'],
  FR: ['fr'],
  ES: ['es'],
  IT: ['it'],
  NL: ['nl'],
  BE: ['com.be', 'nl', 'fr'],
  SE: ['se'],
  PL: ['pl'],
  AU: ['com.au'],
  NZ: ['com.au'],
  JP: ['co.jp'],
  SG: ['sg'],
  AE: ['ae'],
  SA: ['sa'],
  EG: ['eg'],
  TR: ['com.tr'],
  BR: ['com.br'],
  MX: ['com.mx'],
};

/** Jumia's site in the countries we link to. */
const JUMIA_BY_COUNTRY: Record<string, string> = {
  NG: 'www.jumia.com.ng',
  GH: 'www.jumia.com.gh',
  KE: 'www.jumia.co.ke',
};

/** Amazon tracking tags look like "knowzone-20": letters, digits and hyphens. */
const TAG = /^[a-z0-9][a-z0-9-]{1,62}$/i;

/**
 * AMAZON_ASSOCIATE_TAGS as store → tag. Either "com:knowzone-20,co.uk:knowzone-21" or JSON
 * ({"com":"knowzone-20","co.uk":"knowzone-21"}). Stores may be written "amazon.co.uk" or ".co.uk".
 * Unknown stores and malformed tags are dropped: a link is only built from a tag we can trust.
 */
export function amazonTags(raw: string): Map<string, string> {
  const text = raw.trim();
  let pairs: [string, unknown][] = [];
  if (text.startsWith('{')) {
    try {
      pairs = Object.entries(JSON.parse(text) as Record<string, unknown>);
    } catch {
      pairs = [];
    }
  } else {
    pairs = text
      .split(/[,;\s]+/)
      .filter(Boolean)
      .map((p) => {
        const at = p.search(/[:=]/);
        return at < 0 ? ['', ''] : [p.slice(0, at), p.slice(at + 1)];
      });
  }
  const tags = new Map<string, string>();
  for (const [store, tag] of pairs) {
    const tld = store
      .trim()
      .toLowerCase()
      .replace(/^(www\.)?(amazon)?\./, '');
    const value = typeof tag === 'string' ? tag.trim() : '';
    if (AMAZON_STORES.has(tld) && TAG.test(value)) tags.set(tld, value);
  }
  return tags;
}

/** The uk book list is the United Kingdom's; everything else is already an ISO code. */
const iso = (country?: string | null) => {
  const c = (country ?? '').trim().toUpperCase();
  return c === 'UK' ? 'GB' : /^[A-Z]{2}$/.test(c) ? c : '';
};

/** The Amazon store for a country, with its tag: the country's own if it has a tag, else amazon.com. */
export function amazonStore(country: string | null | undefined, tags: Map<string, string>) {
  for (const tld of [...(AMAZON_BY_COUNTRY[iso(country)] ?? []), 'com']) {
    const tag = tags.get(tld);
    if (tag) return { tld, tag };
  }
  return null;
}

const words = (s: string) => s.replace(/\s+/g, ' ').trim();
const isbnOf = (book: BuyBook) => (book.isbn ?? '').replace(/[^0-9Xx]/g, '').toUpperCase();

/** What to search Amazon for: the ISBN finds the exact edition; without one, the title and first author. */
export function amazonQuery(book: BuyBook) {
  const isbn = isbnOf(book);
  if (isbn.length === 10 || isbn.length === 13) return isbn;
  return words([book.title, book.authors?.[0] ?? ''].join(' '));
}

/** Jumia's listings rarely carry ISBNs or authors, so its search gets the title alone. */
export const jumiaQuery = (book: BuyBook) => words(book.title);

/**
 * The template must be an https address with a place for the search: {url} (the Jumia search page,
 * encoded) or {query} (the search words, encoded). {domain} is the country's Jumia site.
 */
const jumiaTemplate = (raw: string) => {
  const t = raw.trim();
  return /^https:\/\/\S+$/.test(t) && /\{(url|query)\}/.test(t) ? t : null;
};

/**
 * Where a student in `country` can buy this book: Jumia first where it sells (Nigeria, Ghana,
 * Kenya), then Amazon. Free books, and shops without a tag, get nothing.
 */
export function buyLinks(
  book: BuyBook,
  country?: string | null,
  env: BuyConfig = { amazonTags: config.AMAZON_ASSOCIATE_TAGS, jumiaTemplate: config.JUMIA_LINK_TEMPLATE },
): BuyLink[] {
  if (book.free || !words(book.title)) return [];
  const links: BuyLink[] = [];

  const domain = JUMIA_BY_COUNTRY[iso(country)];
  const template = jumiaTemplate(env.jumiaTemplate);
  if (domain && template) {
    const query = encodeURIComponent(jumiaQuery(book));
    const search = `https://${domain}/catalog/?q=${query}`;
    links.push({
      store: 'jumia',
      label: 'Jumia',
      url: template
        .replace(/\{url\}/g, encodeURIComponent(search))
        .replace(/\{query\}/g, query)
        .replace(/\{domain\}/g, domain),
    });
  }

  const amazon = amazonStore(country, amazonTags(env.amazonTags));
  if (amazon)
    links.push({
      store: 'amazon',
      label: 'Amazon',
      url: `https://www.amazon.${amazon.tld}/s?k=${encodeURIComponent(amazonQuery(book))}&tag=${encodeURIComponent(amazon.tag)}`,
    });
  return links;
}
