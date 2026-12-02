import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { config } from '../src/config.js';
import { country, useCountries, useCourseBooks } from '../src/services/books.js';
import { amazonQuery, amazonStore, amazonTags, buyLinks, type BuyConfig } from '../src/services/buy-links.js';
import { http } from './helpers.js';

const TAGS = 'com:knowzone-20,co.uk:knowzone-21,in:knowzone0b-21,ca:knowzone0c-20,de:knowzone07-21';
const JUMIA = 'https://kol.example.com/api/click/custom/abc/def?r={url}';
const env: BuyConfig = { amazonTags: TAGS, jumiaTemplate: JUMIA };
const paid = { title: 'New General Mathematics', authors: ['M. F. Macrae'], isbn: null as string | null, free: false };
const amazon = (c: string | null, e = env, b = paid) => buyLinks(b, c, e).find((l) => l.store === 'amazon')?.url;
const jumia = (c: string | null, e = env, b = paid) => buyLinks(b, c, e).find((l) => l.store === 'jumia')?.url;

describe('Amazon tracking tags', () => {
  it('reads store:tag pairs and JSON, with stores written any of the usual ways', () => {
    expect([...amazonTags('com:knowzone-20, amazon.co.uk=knowzone-21;.in:knowzone0b-21')]).toEqual([
      ['com', 'knowzone-20'],
      ['co.uk', 'knowzone-21'],
      ['in', 'knowzone0b-21'],
    ]);
    expect([...amazonTags('{"com":"knowzone-20","www.amazon.ca":"knowzone0c-20"}')]).toEqual([
      ['com', 'knowzone-20'],
      ['ca', 'knowzone0c-20'],
    ]);
  });

  it('drops unknown stores, malformed tags and broken JSON', () => {
    expect(amazonTags('').size).toBe(0);
    expect(amazonTags('{"com":').size).toBe(0);
    expect(amazonTags('{"com":20}').size).toBe(0);
    expect([...amazonTags('ng:knowzone-20,com:bad&x=1,co.uk:,de,ca:ok-20')]).toEqual([['ca', 'ok-20']]);
  });
});

describe('where to buy a book', () => {
  it('picks the Amazon store for the student’s country', () => {
    expect(amazon('US')).toMatch(/^https:\/\/www\.amazon\.com\/s\?k=.*&tag=knowzone-20$/);
    expect(amazon('GB')).toMatch(/^https:\/\/www\.amazon\.co\.uk\/s\?.*&tag=knowzone-21$/);
    // The uk book list is the United Kingdom's.
    expect(amazon('uk')).toContain('amazon.co.uk');
    expect(amazon('IN')).toMatch(/amazon\.in\/s\?.*&tag=knowzone0b-21$/);
    expect(amazon('CA')).toMatch(/amazon\.ca\/s\?.*&tag=knowzone0c-20$/);
    expect(amazon('DE')).toMatch(/amazon\.de\/s\?.*&tag=knowzone07-21$/);
    expect(amazon('AT')).toContain('amazon.de');
  });

  it('sends Nigeria, Ghana, Kenya and everyone else to amazon.com', () => {
    for (const c of ['NG', 'GH', 'KE', 'ZA', 'ZZ', 'world', '', null])
      expect(amazon(c)).toMatch(/^https:\/\/www\.amazon\.com\/s\?.*&tag=knowzone-20$/);
  });

  it('falls back to amazon.com when the country’s own store has no tag, and never mixes tags', () => {
    expect(amazon('FR')).toMatch(/amazon\.com\/s\?.*&tag=knowzone-20$/);
    expect(amazonStore('IE', amazonTags(TAGS))).toEqual({ tld: 'co.uk', tag: 'knowzone-21' });
    // Only a UK tag: the UK gets a link, nobody else does.
    const ukOnly = { ...env, amazonTags: 'co.uk:knowzone-21' };
    expect(amazon('GB', ukOnly)).toContain('amazon.co.uk');
    expect(amazon('US', ukOnly)).toBeUndefined();
    expect(amazon('NG', ukOnly)).toBeUndefined();
  });

  it('searches by ISBN when there is one, else by title and first author', () => {
    expect(amazon('US', env, { ...paid, isbn: '978-0-19-835196-2' })).toBe(
      'https://www.amazon.com/s?k=9780198351962&tag=knowzone-20',
    );
    expect(amazonQuery({ ...paid, isbn: '0-19-835196-x' })).toBe('019835196X');
    // Not an ISBN (wrong length): the title is the better search.
    expect(amazonQuery({ ...paid, isbn: '12345' })).toBe('New General Mathematics M. F. Macrae');
    expect(amazon('US')).toBe(
      'https://www.amazon.com/s?k=New%20General%20Mathematics%20M.%20F.%20Macrae&tag=knowzone-20',
    );
    expect(amazonQuery({ title: '  Things   Fall Apart ', authors: [], free: false })).toBe('Things Fall Apart');
  });

  it('encodes the search, so a title can’t add or change parameters', () => {
    const url = amazon('US', env, {
      title: 'Physics & Chemistry: Q&A? #1 &tag=evil-20',
      authors: ['Chinụa Achebe'],
      isbn: null,
      free: false,
    })!;
    const parsed = new URL(url);
    expect([...parsed.searchParams.keys()]).toEqual(['k', 'tag']);
    expect(parsed.searchParams.get('k')).toBe('Physics & Chemistry: Q&A? #1 &tag=evil-20 Chinụa Achebe');
    expect(parsed.searchParams.get('tag')).toBe('knowzone-20');
    expect(parsed.hash).toBe('');
  });

  it('adds Jumia in Nigeria, Ghana and Kenya only, before Amazon', () => {
    expect(buyLinks(paid, 'NG', env).map((l) => [l.store, l.label])).toEqual([
      ['jumia', 'Jumia'],
      ['amazon', 'Amazon'],
    ]);
    const search = (domain: string) => encodeURIComponent(`https://${domain}/catalog/?q=New%20General%20Mathematics`);
    expect(jumia('NG')).toBe(`https://kol.example.com/api/click/custom/abc/def?r=${search('www.jumia.com.ng')}`);
    expect(jumia('gh')).toContain(search('www.jumia.com.gh'));
    expect(jumia('KE')).toContain(search('www.jumia.co.ke'));
    for (const c of ['US', 'GB', 'ZA', 'ZZ', null]) expect(jumia(c)).toBeUndefined();
  });

  it('fills {query} and {domain} in a Jumia template', () => {
    const e = { ...env, jumiaTemplate: 'https://{domain}/catalog/?q={query}&aff=kz1' };
    expect(jumia('KE', e, { ...paid, title: 'Kiswahili & Fasihi' })).toBe(
      'https://www.jumia.co.ke/catalog/?q=Kiswahili%20%26%20Fasihi&aff=kz1',
    );
  });

  it('shows no link for a shop without a tag', () => {
    expect(buyLinks(paid, 'NG', { amazonTags: '', jumiaTemplate: '' })).toEqual([]);
    expect(buyLinks(paid, 'NG', { amazonTags: TAGS, jumiaTemplate: '' }).map((l) => l.store)).toEqual(['amazon']);
    expect(buyLinks(paid, 'NG', { amazonTags: '', jumiaTemplate: JUMIA }).map((l) => l.store)).toEqual(['jumia']);
    // A template with nowhere to put the book, or not https, is not a link we can use.
    for (const t of ['https://kol.example.com/abc', 'http://kol.example.com/?r={url}', 'kz1'])
      expect(jumia('NG', { ...env, jumiaTemplate: t })).toBeUndefined();
  });

  it('never offers a free book for sale', () => {
    expect(buyLinks({ ...paid, free: true }, 'NG', env)).toEqual([]);
  });
});

describe('book lists carry the links', () => {
  const before = { tags: config.AMAZON_ASSOCIATE_TAGS, jumia: config.JUMIA_LINK_TEMPLATE };
  const book = (id: string, free: boolean, isbn: string | null = null) => ({
    id,
    title: id.replace(/-/g, ' '),
    authors: ['A. Author'],
    publisher: 'Learn Africa',
    isbn,
    free,
    readUrl: free ? `https://openstax.org/details/books/${id}` : null,
    sources: ['https://example.com/source'],
  });
  beforeAll(() => {
    useCountries([
      {
        ...country('ng')!,
        books: [
          { ...book('prealgebra-2e', true), placements: [{ subject: 'mathematics', levels: ['jss1'] }] },
          { ...book('new-general-mathematics', false), placements: [{ subject: 'mathematics', levels: ['jss1'] }] },
        ],
      },
    ]);
    useCourseBooks([
      {
        ...book('principles-of-economics', false, '9780357038314'),
        placements: [{ course: 'economics', levels: ['intro'] }],
      },
    ]);
  });
  afterAll(() => {
    useCountries(null);
    useCourseBooks(null);
    config.AMAZON_ASSOCIATE_TAGS = before.tags;
    config.JUMIA_LINK_TEMPLATE = before.jumia;
  });

  it('has none until the shops are set up', async () => {
    config.AMAZON_ASSOCIATE_TAGS = '';
    config.JUMIA_LINK_TEMPLATE = '';
    const { body } = await http().get('/books/countries/ng/subjects/mathematics?level=jss1').expect(200);
    expect(body.books.map((b: { buy: unknown[] }) => b.buy)).toEqual([[], []]);
  });

  it('gives a paid school book its country’s shops, or the student’s own', async () => {
    config.AMAZON_ASSOCIATE_TAGS = TAGS;
    config.JUMIA_LINK_TEMPLATE = JUMIA;
    const at = async (path: string) => (await http().get(path).expect(200)).body.books;
    const [free, paidBook] = await at('/books/countries/ng/subjects/mathematics?level=jss1');
    expect(free.buy).toEqual([]);
    expect(paidBook.buy.map((l: { store: string }) => l.store)).toEqual(['jumia', 'amazon']);
    expect(paidBook.buy[1].url).toBe(
      'https://www.amazon.com/s?k=new%20general%20mathematics%20A.%20Author&tag=knowzone-20',
    );
    // A Nigerian book list read by a student in the UK.
    const uk = (await at('/books/countries/ng/subjects/mathematics?level=jss1&region=GB'))[1].buy;
    expect(uk).toEqual([{ store: 'amazon', label: 'Amazon', url: expect.stringContaining('amazon.co.uk/s?k=') }]);
    // A region that isn't a country code is ignored.
    const odd = (await at('/books/countries/ng/subjects/mathematics?level=jss1&region=nowhere'))[1].buy;
    expect(odd).toHaveLength(2);
  });

  it('gives a paid course book the student’s shops, by ISBN', async () => {
    config.AMAZON_ASSOCIATE_TAGS = TAGS;
    config.JUMIA_LINK_TEMPLATE = JUMIA;
    const ke = (await http().get('/books/courses/economics?stage=undergraduate&region=KE').expect(200)).body.books[0];
    expect(ke.buy.map((l: { store: string }) => l.store)).toEqual(['jumia', 'amazon']);
    expect(ke.buy[1].url).toBe('https://www.amazon.com/s?k=9780357038314&tag=knowzone-20');
    const none = (await http().get('/books/courses/economics?stage=undergraduate').expect(200)).body.books[0];
    expect(none.buy.map((l: { url: string }) => l.url)).toEqual([
      'https://www.amazon.com/s?k=9780357038314&tag=knowzone-20',
    ]);
  });
});
