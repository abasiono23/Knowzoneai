import { AppError } from '../lib/errors.js';

/**
 * Checks on text people write for others that don't need the moderation service: ways to take a
 * conversation off Knowzone (phone numbers, email addresses, @handles, links) and words that make
 * an account look like Knowzone staff. Many learners are minors, so names, bios and what teachers
 * post to a class must not carry a way to reach someone outside the app.
 */

/**
 * A phone number: 10 to 15 digits together, or split by spaces, dashes or brackets when it starts
 * with "+" or "0" ("0809 111 6264", "+234-809-111-6264"), or written like "(555) 123-4567". Dates,
 * times and decimals are left alone.
 */
const PHONE =
  /(?<![\d.,])(?:\d{10,15}|\+(?:[\s()-]{0,2}\d){9,15}|0(?:[\s()-]{0,2}\d){9,13}|\(?\d{3}\)?[\s-]\d{3}[\s-]\d{4})(?![\d:]|[.,]\d)/;
const EMAIL = /[\w.+-]+\s?@\s?[\w-]+\s?\.\s?[a-z]{2,}/i;
const HANDLE = /(?:^|[^\w@])@[a-z0-9_.]{2,}/i;
const LINK = /https?:\/\/|\bwww\.[a-z0-9-]|\b(?:wa\.me|t\.me|telegram\.me|chat\.whatsapp\.com|discord\.gg|bit\.ly)\b/i;
const DOMAIN = /\b[a-z0-9-]{2,}\.(?:com|net|org|ng|io|me|co|app|xyz|info|link|ly|gg|tv|live|site|online)\b(?!\.\w)/i;
const APPS = /\b(?:whats\s?app|telegram|snap\s?chat|instagram|insta|tik\s?tok|discord|facebook|messenger)\s*(?:me|group|link|number|no\.?|handle|id|:|-|@)/i;

export type ContactKind = 'phone' | 'email' | 'handle' | 'link';

/** The first way of reaching someone outside the app found in the text, if any. */
export function contactIn(text: string): ContactKind | null {
  if (EMAIL.test(text)) return 'email';
  if (LINK.test(text) || DOMAIN.test(text) || APPS.test(text)) return 'link';
  if (HANDLE.test(text)) return 'handle';
  if (PHONE.test(text)) return 'phone';
  return null;
}

/** Refuses text carrying a phone number, email address, @handle or link. */
export function refuseContact(text: string, message = 'Please leave out phone numbers, email addresses, @names and links.') {
  if (contactIn(text)) throw new AppError(422, message, 'contact-info');
}

/** Words that would make a name look like it speaks for Knowzone. */
const RESERVED = ['knowzone', 'admin', 'support', 'staff', 'moderator', 'official'];
/** Letters people swap in to get past a word list ("adm1n", "kn0wzone"). */
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/0/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's');

/**
 * Whether a display name or username uses a reserved word. Names are matched by whole word, so
 * "Stafford" and "Adminatu" are fine; usernames have no spaces, so their parts between underscores
 * and digits are checked, and "knowzone", "admin" and "moderator" anywhere.
 */
export function reservedIn(text: string, kind: 'name' | 'username' = 'name') {
  const t = plain(text);
  if (/knowzone|know_?zone/.test(t.replace(/[\s._-]+/g, kind === 'name' ? '' : '_'))) return true;
  if (kind === 'username' && /admin|moderator/.test(t)) return true;
  return t.split(/[^a-z]+/).some((word) => RESERVED.includes(word) || RESERVED.includes(word.replace(/s$/, '')));
}
