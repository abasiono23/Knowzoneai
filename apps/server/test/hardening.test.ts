import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { describeError } from '../src/app.js';
import { config, corsOrigins } from '../src/config.js';
import { prisma } from '../src/db.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { readerBook, readerHosts, useCountries, useCourseBooks, type Country } from '../src/services/books.js';
import { cleanUp, SESSION_IDLE_DAYS } from '../src/services/jobs.js';
import { emailConfirmed, type SupabaseClaims } from '../src/services/supabase.js';
import { app, http, signIn, supabaseToken } from './helpers.js';

const DAY = 86_400_000;

describe('CORS origins', () => {
  it('reads a comma list, tidied, and keeps "*" as "any"', () => {
    expect(corsOrigins('*')).toBeNull();
    expect(corsOrigins('')).toBeNull();
    expect(corsOrigins('https://app.knowzoneai.com, https://www.knowzoneai.com/ ,https://knowzoneai.com')).toEqual([
      'https://app.knowzoneai.com',
      'https://www.knowzoneai.com',
      'https://knowzoneai.com',
    ]);
  });

  it('is set to the app and the website in production (render.yaml)', () => {
    const yaml = readFileSync(join(import.meta.dirname, '..', '..', '..', 'render.yaml'), 'utf8');
    const value = /- key: CORS_ORIGIN\s+value: (.+)/.exec(yaml)?.[1]?.trim().replace(/^['"]|['"]$/g, '');
    expect(value).toBeTruthy();
    const origins = corsOrigins(value!)!;
    expect(origins).toEqual(expect.arrayContaining(['https://app.knowzoneai.com', 'https://www.knowzoneai.com', 'https://knowzoneai.com']));
    for (const o of origins) expect(new URL(o).origin).toBe(o);
  });

  it('answers only the listed origins', async () => {
    const before = config.CORS_ORIGIN;
    config.CORS_ORIGIN = 'https://app.knowzoneai.com, https://www.knowzoneai.com';
    try {
      const { createApp } = await import('../src/app.js');
      const listed = createApp();
      const { default: request } = await import('supertest');
      const ok = await request(listed).get('/health').set('Origin', 'https://www.knowzoneai.com').expect(200);
      expect(ok.headers['access-control-allow-origin']).toBe('https://www.knowzoneai.com');
      const other = await request(listed).get('/health').set('Origin', 'https://evil.example').expect(200);
      expect(other.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      config.CORS_ORIGIN = before;
    }
  });
});

describe('what the log keeps of an error', () => {
  it('keeps the name, the message and Prisma’s code, and nothing else', () => {
    const err = new Prisma.PrismaClientKnownRequestError(
      '\nInvalid `prisma.user.create()` invocation:\n\n{ data: { email: "amara@example.com", password: "hunter2" } }\n\nUnique constraint failed on the fields: (`email`)',
      { code: 'P2002', clientVersion: '7', meta: { target: ['email'], secret: 'do-not-log' } },
    );
    const kept = describeError(err);
    expect(kept).toEqual({ name: 'PrismaClientKnownRequestError', message: 'Unique constraint failed on the fields: (`email`)', code: 'P2002' });
    expect(JSON.stringify(kept)).not.toMatch(/amara|hunter2|do-not-log/);

    const plain = Object.assign(new Error('socket hang up'), { config: { headers: { Authorization: 'Bearer sk-secret' } }, code: 'ECONNRESET' });
    expect(describeError(plain)).toEqual({ name: 'Error', message: 'socket hang up' });
    expect(describeError('just a string')).toEqual({ name: 'Error', message: 'just a string' });
  });

  it('is all that reaches the log when a request fails', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = vi.spyOn(prisma.user, 'findUnique').mockRejectedValueOnce(
      Object.assign(new Error('connect failed'), { query: 'SELECT * FROM "User" WHERE email = \'amara@example.com\'' }),
    );
    try {
      const token = await supabaseToken();
      const res = await http().get('/me').set('Authorization', `Bearer ${token}`).expect(500);
      expect(res.body.error).toMatch(/went wrong on our side/);
      expect(logged).toHaveBeenCalledWith('Request failed:', { name: 'Error', message: 'connect failed' });
      expect(JSON.stringify(logged.mock.calls)).not.toContain('amara@example.com');
    } finally {
      boom.mockRestore();
      logged.mockRestore();
    }
  });
});

describe('old sessions', () => {
  it('are deleted once idle for more than 90 days, with the revoked ones a week on', async () => {
    const { sub } = await signIn();
    const now = Date.now();
    const row = (id: string, lastActiveAt: number, revokedAt?: number) => ({
      id,
      userId: sub,
      device: 'Phone',
      platform: 'android',
      location: 'Lagos, NG',
      lastActiveAt: new Date(lastActiveAt),
      revokedAt: revokedAt ? new Date(revokedAt) : null,
    });
    await prisma.session.createMany({
      data: [
        row('idle-91', now - (SESSION_IDLE_DAYS + 1) * DAY),
        row('idle-89', now - (SESSION_IDLE_DAYS - 1) * DAY),
        row('revoked-old', now - 9 * DAY, now - 8 * DAY),
        row('revoked-new', now - 2 * DAY, now - DAY),
      ],
    });
    await cleanUp();
    const left = (await prisma.session.findMany({ where: { id: { in: ['idle-91', 'idle-89', 'revoked-old', 'revoked-new'] } } })).map((s) => s.id).sort();
    expect(left).toEqual(['idle-89', 'revoked-new']);
    // The session in use right now is untouched.
    expect(await prisma.session.count({ where: { userId: sub } })).toBe(3);
  });
});

describe('staff access needs a confirmed email address', () => {
  const ADMIN = 'owner@hardening.example';
  const before = config.ADMIN_EMAILS;
  beforeAll(() => {
    config.ADMIN_EMAILS = ADMIN;
  });
  afterAll(() => {
    config.ADMIN_EMAILS = before;
  });

  it('turns away a staff email that was never confirmed, and lets it in once it is', async () => {
    const unconfirmed = await signIn({ email: ADMIN, sub: '11111111-1111-4111-8111-111111111111', metadata: { email_verified: false } });
    const no = await unconfirmed.as.get('/admin/me').expect(403);
    expect(no.body.reason).toBe('email-unverified');
    await unconfirmed.as.get('/admin/users').expect(403);

    // A token with no claim either way is not proof.
    const silent = await new (await import('jose')).SignJWT({ email: ADMIN, session_id: 'sess-silent', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {} })
      .setProtectedHeader({ alg: 'ES256', kid: (await import('./keys.js')).testKeys.kid })
      .setSubject('11111111-1111-4111-8111-111111111111')
      .setIssuer('https://test-project.supabase.co/auth/v1')
      .setAudience('authenticated')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign((await import('./keys.js')).testKeys.privateKey!);
    await http().get('/admin/me').set('Authorization', `Bearer ${silent}`).expect(403);

    const confirmed = await signIn({ email: ADMIN, sub: '11111111-1111-4111-8111-111111111111' });
    expect((await confirmed.as.get('/admin/me').expect(200)).body).toMatchObject({ email: ADMIN, role: 'superadmin' });
    // Someone not on the list is turned away as before, confirmed or not.
    const learner = await signIn({ email: 'learner@hardening.example' });
    expect((await learner.as.get('/admin/me').expect(403)).body.reason).toBeUndefined();
  });

  it('goes by Supabase’s own record when it can be asked, not by the token’s claim', async () => {
    const claims = (email: string, verified: boolean | undefined, sub: string): SupabaseClaims => ({
      sub,
      email,
      session_id: 's',
      user_metadata: verified === undefined ? {} : { email_verified: verified },
    });
    const record = (user: { email?: string; email_confirmed_at?: string | null } | null) => async () => user;

    // Supabase says confirmed, for this address: yes, whatever the claim says.
    expect(await emailConfirmed(claims('a@x.example', false, 'u1'), record({ email: 'A@x.example', email_confirmed_at: '2026-11-01T10:00:00Z' }))).toBe(true);
    // The claim says yes (it sits in metadata the account holder can edit), Supabase says no: no.
    expect(await emailConfirmed(claims('b@x.example', true, 'u2'), record({ email: 'b@x.example', email_confirmed_at: null }))).toBe(false);
    // Confirmed, but for another address than the token's; no such user; Supabase unreachable: no.
    expect(await emailConfirmed(claims('c@x.example', true, 'u3'), record({ email: 'old@x.example', email_confirmed_at: '2026-11-01T10:00:00Z' }))).toBe(false);
    expect(await emailConfirmed(claims('d@x.example', true, 'u4'), record(null))).toBe(false);
    expect(
      await emailConfirmed(claims('e@x.example', true, 'u5'), async () => {
        throw new Error('timeout');
      }),
    ).toBe(false);
    // Without the server key Supabase can't be asked: the claim decides, and only an explicit yes counts.
    const cannotAsk = async () => undefined;
    expect(await emailConfirmed(claims('f@x.example', true, 'u6'), cannotAsk)).toBe(true);
    expect(await emailConfirmed(claims('g@x.example', undefined, 'u7'), cannotAsk)).toBe(false);
    expect(await emailConfirmed(undefined, cannotAsk)).toBe(false);
  });
});

describe('the book reader opens only what the book lists say', () => {
  const book = (id: string, readUrl: string | null, extra: object = {}) => ({
    id,
    title: `Book ${id}`,
    authors: ['A. Author'],
    publisher: 'Open Press',
    free: true,
    readUrl,
    license: 'CC BY 4.0',
    placements: [{ course: 'economics', levels: ['intro'] }],
    sources: ['https://example.com/source'],
    ...extra,
  });
  beforeAll(() => {
    useCountries([] as Country[]);
    useCourseBooks([
      book('good-book', 'https://openstax.org/books/good/pages/1'),
      book('other-site', 'https://Books.Example.org/read/other'),
      book('plain-http', 'http://insecure.example/book'),
      book('script-book', 'javascript:alert(document.domain)'),
      book('with-login', 'https://user:pass@openstax.org/books/x'),
      book('no-reader', null, { free: false }),
    ] as never);
  });
  afterAll(() => {
    useCountries(null);
    useCourseBooks(null);
  });
  afterEach(() => vi.restoreAllMocks());

  it('answers a book’s address by its id, with the sites books are read on', async () => {
    const res = await http().get('/books/reader/good-book').expect(200);
    expect(res.body.book).toEqual({ id: 'good-book', title: 'Book good-book', readUrl: 'https://openstax.org/books/good/pages/1' });
    expect(res.body.hosts).toEqual(['books.example.org', 'openstax.org']);
    expect(readerHosts()).toEqual(['books.example.org', 'openstax.org']);
  });

  it('has nothing for an unknown book, one with no reader, or an address that isn’t plain https', async () => {
    for (const id of ['nope', 'no-reader', 'plain-http', 'script-book', 'with-login', encodeURIComponent('https://evil.example/')])
      await http().get(`/books/reader/${id}`).expect(404);
    expect(readerBook('plain-http')).toBeNull();
    expect(readerBook('script-book')).toBeNull();
    // An address in the link is ignored: the book's own address is what comes back.
    const res = await http().get('/books/reader/good-book?readUrl=https://evil.example/').expect(200);
    expect(res.body.book.readUrl).toBe('https://openstax.org/books/good/pages/1');
    expect(app).toBeDefined();
  });
});

describe('the web app’s Content-Security-Policy (apps/mobile/vercel.json)', () => {
  const vercel = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'mobile', 'vercel.json'), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const policy = vercel.headers.find((h) => h.source === '/(.*)')?.headers.find((h) => h.key === 'Content-Security-Policy')?.value ?? '';
  const directive = (name: string) => (new RegExp(`(?:^|; )${name} ([^;]*)`).exec(policy)?.[1] ?? '').split(' ');

  it('lets every site a free book is read on be shown in the reader, and nothing unexpected', () => {
    // The real book lists (the fixtures of the tests above are gone by now).
    const hosts = readerHosts();
    expect(hosts.length).toBeGreaterThan(20);
    const framed = directive('frame-src');
    // A book from a new site was added: run `npm run csp` in apps/mobile and deploy the web app.
    expect(hosts.filter((h) => !framed.includes(`https://${h}`))).toEqual([]);
    expect(framed).toEqual(expect.arrayContaining(['https://www.youtube.com', 'https://www.youtube-nocookie.com']));
    // Nothing is framed that isn't YouTube or a book site.
    expect(framed.filter((s) => !['https://www.youtube.com', 'https://www.youtube-nocookie.com'].includes(s) && !hosts.includes(s.replace('https://', '')))).toEqual([]);
  });

  it('runs no inline or evaluated script, and talks only to the API and Supabase', () => {
    expect(directive('default-src')).toEqual(["'self'"]);
    const scripts = directive('script-src');
    expect(scripts).toContain("'self'");
    expect(scripts.filter((s) => s !== "'self'" && !/^'sha256-[A-Za-z0-9+/=]+'$/.test(s))).toEqual([]);
    expect(policy).not.toMatch(/unsafe-eval/);
    expect(directive('connect-src')).toEqual(["'self'", 'https://knowzone-api.onrender.com', 'https://eqywwpiopweafabfymac.supabase.co', 'wss://eqywwpiopweafabfymac.supabase.co', 'blob:', 'data:']);
    expect(directive('object-src')).toEqual(["'none'"]);
    expect(directive('frame-ancestors')).toEqual(["'none'"]);
    expect(directive('base-uri')).toEqual(["'self'"]);
  });
});
