import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { config } from '../src/config.js';
import { prisma } from '../src/db.js';
import { CRISIS_MESSAGE, CRISIS_RULE, HELPLINES } from '../src/services/crisis.js';
import { toPublicUpload } from '../src/services/school-uploads.js';
import { contactIn, reservedIn } from '../src/services/text-safety.js';
import { tutorInstructions } from '../src/services/tutor-ai.js';
import { CONSENT, http, signIn } from './helpers.js';

// Moderation flags anything containing "nasty".
vi.mock('../src/services/ai.js', async (original) => ({
  ...(await original<typeof import('../src/services/ai.js')>()),
  openaiClient: () => ({
    moderations: { create: async ({ input }: { input: string }) => ({ results: [{ flagged: /nasty/i.test(input) }] }) },
  }),
}));

describe('contact details and reserved words', () => {
  it('finds phone numbers, emails, @names and links however they are written', () => {
    const found: [string, string][] = [
      ['08091116264', 'phone'],
      ['0809 111 6264', 'phone'],
      ['0809-111-6264', 'phone'],
      ['+2348091116264', 'phone'],
      ['+234 (0) 809 111 6264', 'phone'],
      ['call (555) 123-4567 now', 'phone'],
      ['my no is 2348091116264.', 'phone'],
      ['ada@example.com', 'email'],
      ['ada.obi+school@mail.example.ng', 'email'],
      ['ada @ gmail . com', 'email'],
      ['follow @ada_obi', 'handle'],
      ['@tutor.bello', 'handle'],
      ['https://example.com/x', 'link'],
      ['http://10.0.0.1', 'link'],
      ['www.example.org', 'link'],
      ['wa.me/2348091116264', 'link'],
      ['t.me/adaobi', 'link'],
      ['chat.whatsapp.com/AbC', 'link'],
      ['discord.gg/abc', 'link'],
      ['adaobi.com', 'link'],
      ['my-site.com.ng', 'link'],
      ['WhatsApp me', 'link'],
      ['whats app group', 'link'],
      ['snapchat: adaobi', 'link'],
      ['Telegram @adaobi', 'link'],
    ];
    for (const [text, kind] of found) expect(contactIn(text), text).toBe(kind);
  });

  it('leaves ordinary school writing alone', () => {
    for (const text of [
      'Test on 12/03/2026 at 10:30',
      'Due 2026-12-10 09:00',
      'Revise pages 120-135 and 200-210',
      'Avogadro: 6.02214076 × 10^23; c = 299,792,458 m/s; pi = 3.14159265358979',
      'Scored 298/400 in JAMB 2026',
      'Read chapters 3.Come ready, i.e. with your notes',
      'Mr. Bello teaches SS2. Mrs. Ade teaches SS3.',
      'The population is 1,000,000 or 1.5 million',
      'WhatsApp was founded in 2009',
      'Send it to me @ break time',
      'x = 12 - 3 - 4 - 5',
      'Kings College, Lagos',
      'Amara O.',
    ])
      expect(contactIn(text), text).toBeNull();
  });

  it('spots names that pose as Knowzone staff, without tripping on real names', () => {
    for (const name of ['Knowzone', 'KNOW ZONE', 'Know-Zone Team', 'Kn0wz0ne', 'Admin', 'ADM1N Ada', 'Ada (Support)', 'Staff', 'Moderators', 'The Official Ada'])
      expect(reservedIn(name), name).toBe(true);
    for (const name of ['Stafford Ade', 'Adminatu Bello', 'Supportive Sam', 'Officialdom Jones', 'Amara Okeke', 'Zoë Knowles', 'محمد علي', '李雷'])
      expect(reservedIn(name), name).toBe(false);
    for (const username of ['knowzone', 'know_zone', 'the_admin', 'superadmin99', 'moderator_x', 'ada_official', 'kz_support', 'staff_ng'])
      expect(reservedIn(username, 'username'), username).toBe(true);
    for (const username of ['stafford_j', 'ada_2009', 'supporter1', 'officially_ada'])
      expect(reservedIn(username, 'username'), username).toBe(false);
  });
});

describe('Kora when a learner is in danger', () => {
  it('uses only helplines checked against the organisations’ own sites', () => {
    // Mentally Aware Nigeria Initiative, from mentallyaware.org/contact (checked 2 December 2026).
    expect(HELPLINES.nigeria).toEqual({ name: 'Mentally Aware Nigeria Initiative (MANI)', phones: ['0809 111 6264', '0811 168 0686'] });
    expect(HELPLINES.nigeriaEmergency).toBe('112');
    expect(HELPLINES.international).toBe('findahelpline.com');
    // No other phone number is given anywhere in what Kora is told or what the learner is shown.
    const numbers = (text: string) => (text.match(/\+?\d[\d ]{6,}\d/g) ?? []).map((n) => n.trim());
    expect(numbers(CRISIS_RULE)).toEqual(['0809 111 6264', '0811 168 0686']);
    expect(numbers(CRISIS_MESSAGE)).toEqual(['0809 111 6264', '0811 168 0686']);
  });

  it('puts the safety rule in the AI Tutor’s instructions, in every mode and language', () => {
    for (const mode of ['explain', 'steps', 'exam', 'teach-back'] as const)
      for (const language of ['en', 'fr', 'ha', 'yo', 'ar'] as const) {
        const prompt = tutorInstructions(mode, 'beginner', language);
        expect(prompt, `${mode} ${language}`).toContain(CRISIS_RULE);
        // The old rule sent anything "unsafe" back to studying; the safety rule is now its stated exception.
        expect(prompt).toMatch(/steer back to studying and leave the other fields empty\. The one exception is the safety rule below\./);
        // The reply still fits the answer's shape: the message in the summary and body, nothing else filled in.
        expect(prompt).toMatch(/put the whole message in "summary" and "body"/);
      }
    const rule = CRISIS_RULE;
    expect(rule).toMatch(/hurting themselves, thinking about suicide or not wanting to live, being abused, hit, touched or threatened by anyone, or are in any danger/);
    expect(rule).toMatch(/Answer warmly and calmly, in the language the student wrote in/);
    expect(rule).toMatch(/tell a trusted adult today: a parent or guardian, a teacher, or the school counsellor/);
    expect(rule).toMatch(/in any country, findahelpline\.com lists free helplines near them/);
    expect(rule).toMatch(/call the local emergency number \(112 in Nigeria\)/);
    expect(rule).toMatch(/Do not steer back to studying, give study tips, or mention homework or exams in this reply/);
    expect(rule).toMatch(/Never invent a helpline or a phone number/);
  });
});

describe('the Lecturer badge on shared files', () => {
  const upload = (user: { name: string; role: 'teacher' | 'learner'; teacherVerified?: boolean }) =>
    toPublicUpload(
      {
        id: 'u1',
        token: 'tok',
        schoolId: 'unilag',
        courseCode: 'CHM101',
        userId: 'x',
        title: 'Notes',
        kind: 'notes',
        fileName: 'n.pdf',
        mimeType: 'application/pdf',
        size: 10,
        sha256: 'abc',
        rightsAt: new Date(),
        status: 'live',
        heldFor: null,
        reports: 0,
        createdAt: new Date(),
        user,
      } as unknown as Parameters<typeof toPublicUpload>[0],
      'https://api.example.com',
    );

  it('is only for teachers staff have verified', () => {
    expect(upload({ name: 'Ngozi Adeyemi', role: 'teacher', teacherVerified: true }).lecturer).toBe(true);
    // Choosing "I teach" at sign-up isn't enough, and neither is a verified flag on a learner account.
    expect(upload({ name: 'Ngozi Adeyemi', role: 'teacher', teacherVerified: false }).lecturer).toBe(false);
    expect(upload({ name: 'Ngozi Adeyemi', role: 'teacher' }).lecturer).toBe(false);
    expect(upload({ name: 'Ada Obi', role: 'learner', teacherVerified: true }).lecturer).toBe(false);
  });
});

describe('the staff dashboard: safety', () => {
  const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const ADMIN = `boss-${unique()}@example.com`;
  const before = config.ADMIN_EMAILS;
  let boss: Awaited<ReturnType<typeof signIn>>;
  beforeEach(async () => {
    config.ADMIN_EMAILS = ADMIN;
    boss = await signIn({ email: ADMIN, metadata: { name: 'Boss', consent: CONSENT } });
  });
  afterAll(() => {
    config.ADMIN_EMAILS = before;
  });
  const person = (email: string, name: string) => signIn({ email, metadata: { name, consent: CONSENT } });

  it('can turn off comments for an account, alone or with the other limits', async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const set = (body: object) => boss.as.post(`/admin/users/${ada.sub}/restriction`, { kind: 'restricted', reason: 'Rude in chat', ...body });
    expect((await set({ limits: ['comments'] }).expect(200)).body.restriction).toMatchObject({ kind: 'restricted', limits: ['comments'] });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ada.sub } })).restriction).toMatchObject({ limits: ['comments'] });
    // With no list, a restriction covers everything, comments included.
    expect((await set({}).expect(200)).body.restriction.limits).toEqual(['leaderboards', 'battles', 'invites', 'sharing', 'comments']);
    await set({ limits: ['everything'] }).expect(400);
    await set({ limits: [] }).expect(400);
    // The limit really applies: the account can't post in a study room.
    const { room } = (await boss.as.post('/me/study-rooms', { name: 'Maths' }).expect(201)).body;
    await prisma.studyRoomMember.create({ data: { roomId: room.id, userId: ada.sub } });
    expect((await ada.as.post(`/me/study-rooms/${room.id}/messages`, { text: 'hello' }).expect(403)).body.reason).toBe('restricted');
    await boss.as.delete(`/admin/users/${ada.sub}/restriction`).expect(200);
    await ada.as.post(`/me/study-rooms/${room.id}/messages`, { text: 'hello' }).expect(201);
  });

  it('marks a teacher verified (and takes it back), for teacher accounts only', async () => {
    const t = await person('ngozi@example.com', 'Ngozi Adeyemi');
    const learner = await person('ada@example.com', 'Ada Obi');
    await t.as.post('/me/personalization', { learnerType: 'teacher', teacherRole: 'school-teacher', institution: 'Unity College' }).expect(200);
    await t.as.post('/me/onboarding/complete').expect(200);
    expect((await boss.as.get(`/admin/users/${t.sub}`).expect(200)).body).toMatchObject({ role: 'teacher', teacherVerified: false });

    // Only staff can do it: not the teacher themselves, and not on a learner's account.
    await t.as.post(`/admin/users/${t.sub}/teacher-verified`, { verified: true }).expect(403);
    await boss.as.post(`/admin/users/${learner.sub}/teacher-verified`, { verified: true }).expect(403);
    await boss.as.post('/admin/users/nobody/teacher-verified', { verified: true }).expect(404);
    await boss.as.post(`/admin/users/${t.sub}/teacher-verified`, {}).expect(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: t.sub } })).teacherVerified).toBe(false);

    expect((await boss.as.post(`/admin/users/${t.sub}/teacher-verified`, { verified: true }).expect(200)).body).toEqual({ ok: true, teacherVerified: true });
    expect((await boss.as.get(`/admin/users/${t.sub}`).expect(200)).body.teacherVerified).toBe(true);
    expect(await prisma.adminAction.findFirst({ where: { action: 'verified teacher', target: t.sub } })).toMatchObject({ actor: ADMIN });
    // Students now see the teacher as verified.
    const c = (await t.as.post('/teacher/classes', { name: 'SS2 Chemistry', subject: 'Chemistry', level: 'sss' }).expect(201)).body.class;
    expect((await learner.as.post('/classes/join', { code: c.joinCode }).expect(200)).body.teacherVerified).toBe(true);
    await boss.as.post(`/admin/users/${t.sub}/teacher-verified`, { verified: false }).expect(200);
    expect((await learner.as.get(`/classes/${c.id}`).expect(200)).body.class.teacherVerified).toBe(false);
    // The account can't change it itself through its profile.
    await t.as.post('/me/profile', { teacherVerified: true, name: 'Ngozi Adeyemi' });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: t.sub } })).teacherVerified).toBe(false);
  });

  it('shows a reported room message in the safety queue with its context, and deletes it', async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const tobi = await person('tobi@example.com', 'Tobi Ade');
    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Maths' }).expect(201)).body;
    await tobi.as.post('/me/study-rooms/join', { code: room.code }).expect(200);
    const said = (await ada.as.post(`/me/study-rooms/${room.id}/messages`, { text: 'Where do you live? Send me your address.' }).expect(201)).body;
    await tobi.as.post(`/me/study-rooms/${room.id}/messages/${said.id}/report`).expect(200);

    // One report is enough for it to be in the open safety queue.
    const queue = (await boss.as.get('/admin/tickets?status=open&kind=report').expect(200)).body;
    expect(queue.items).toHaveLength(1);
    expect(queue.items[0]).toMatchObject({ kind: 'report', topic: 'safety', subject: 'Report: study room message in "Maths"', user: { email: 'tobi@example.com' } });

    const ticket = (await boss.as.get(`/admin/tickets/${queue.items[0].id}`).expect(200)).body;
    expect(ticket.meta).toMatchObject({ type: 'room-message', itemId: said.id, roomId: room.id, room: 'Maths', author: ada.sub, text: 'Where do you live? Send me your address.' });
    expect(ticket.reported).toMatchObject({
      type: 'room-message',
      message: { id: said.id, text: 'Where do you live? Send me your address.', hidden: false, reports: 1 },
      author: { id: ada.sub, email: 'ada@example.com', name: 'Ada Obi' },
    });

    // Only staff can delete it; once deleted it is gone from the room for everyone.
    await tobi.as.delete(`/admin/room-messages/${said.id}`).expect(403);
    await boss.as.delete(`/admin/room-messages/${said.id}`).expect(200);
    await boss.as.delete(`/admin/room-messages/${said.id}`).expect(404);
    expect(JSON.stringify((await tobi.as.get(`/me/study-rooms/${room.id}`).expect(200)).body.messages)).not.toContain('address');
    expect(await prisma.adminAction.findFirst({ where: { action: 'deleted room message', target: said.id } })).toMatchObject({ actor: ADMIN });
    // The ticket keeps the words that were reported, and now says the message is gone.
    const after = (await boss.as.get(`/admin/tickets/${queue.items[0].id}`).expect(200)).body;
    expect(after.reported).toMatchObject({ type: 'room-message', message: null });
    expect(after.meta.text).toBe('Where do you live? Send me your address.');
  });

  it('shows a reported announcement with its class and teacher, and deletes it', async () => {
    const t = await person('ngozi@example.com', 'Ngozi Adeyemi');
    const kid = await person('zainab@example.com', 'Zainab Musa');
    await t.as.post('/me/personalization', { learnerType: 'teacher', teacherRole: 'school-teacher', institution: 'Unity College' }).expect(200);
    await t.as.post('/me/onboarding/complete').expect(200);
    const c = (await t.as.post('/teacher/classes', { name: 'SS2 Chemistry', subject: 'Chemistry', level: 'sss' }).expect(201)).body.class;
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const n = (await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'Come to my house for extra lessons.' }).expect(201)).body.announcement;
    const sent = (await kid.as.post('/me/report', { type: 'announcement', id: n.id, title: 'SS2 Chemistry', reason: 'Asking for personal details or to meet' }).expect(201)).body.ticket;

    const ticket = (await boss.as.get(`/admin/tickets/${sent.id}`).expect(200)).body;
    expect(ticket.reported).toMatchObject({
      type: 'announcement',
      class: { id: c.id, name: 'SS2 Chemistry', teacher: { id: t.sub, email: 'ngozi@example.com', teacherVerified: false } },
      announcement: { id: n.id, body: 'Come to my house for extra lessons.' },
    });
    await kid.as.delete(`/admin/announcements/${n.id}`).expect(403);
    await boss.as.delete(`/admin/announcements/${n.id}`).expect(200);
    expect((await kid.as.get(`/classes/${c.id}`).expect(200)).body.class.announcements).toEqual([]);
    expect((await boss.as.get(`/admin/tickets/${sent.id}`).expect(200)).body.reported).toMatchObject({ type: 'announcement', announcement: null });
    // An ordinary support request has nothing "reported".
    const plain = (await kid.as.post('/me/help/tickets', { kind: 'support', subject: 'A question', message: 'How do I change my class?' }).expect(201)).body.ticket;
    expect((await boss.as.get(`/admin/tickets/${plain.id}`).expect(200)).body.reported).toBeNull();
  });
});

describe('limits on guessing codes and usernames', () => {
  // The limiters are skipped while NODE_ENV is "test" (they would trip over other tests); here they run for real.
  const live = async (run: () => Promise<void>) => {
    process.env.NODE_ENV = 'production';
    try {
      await run();
    } finally {
      process.env.NODE_ENV = 'test';
    }
  };
  const person = (email: string, name: string) => signIn({ email, metadata: { name, consent: CONSENT } });

  it('slows the public invite-code check to 20 tries in 10 minutes per connection, and gives no surname', async () => {
    const ada = await person('ada@example.com', 'Ada Bello-Okafor Nwosu');
    await live(async () => {
      const ok = await http().post('/referrals/validate').send({ code: ada.user.referralCode }).expect(200);
      expect(ok.body).toEqual({ valid: true, inviterName: 'Ada' });
      for (let i = 0; i < 19; i++) await http().post('/referrals/validate').send({ code: `GUESS${i}` }).expect(200);
      const stopped = await http().post('/referrals/validate').send({ code: ada.user.referralCode }).expect(429);
      expect(stopped.body).toMatchObject({ reason: 'rate-limited' });
      expect(JSON.stringify(stopped.body)).not.toContain('Ada');
    });
  });

  it('slows room-code guessing per account (20 tries) and per connection (60)', async () => {
    const [a, b, c, d] = await Promise.all(['a', 'b', 'c', 'd'].map((x) => person(`${x}@example.com`, `Person ${x.toUpperCase()}`)));
    const { room } = (await a!.as.post('/me/study-rooms', { name: 'Maths' }).expect(201)).body;
    await live(async () => {
      const guess = (who: typeof a, code = 'KZ-AAAAAAAA') => who!.as.post('/me/study-rooms/join', { code });
      for (let i = 0; i < 20; i++) await guess(b).expect(404);
      // The 21st try is refused even with the right code…
      expect((await guess(b, room.code).expect(429)).body.reason).toBe('rate-limited');
      // …while someone else on the same connection can still join,
      await guess(c, room.code).expect(200);
      // until the connection as a whole has made 60 tries.
      for (let i = 0; i < 19; i++) await guess(c).expect(404);
      for (let i = 0; i < 19; i++) await guess(d).expect(404);
      expect((await guess(d, room.code).expect(429)).body.reason).toBe('rate-limited');
    });
    expect(await prisma.studyRoomMember.count({ where: { roomId: room.id } })).toBe(2);
  });

  it('slows looking people up by code or username to 20 tries in 10 minutes per account', async () => {
    const a = await person('a@example.com', 'Person A');
    const b = await person('b@example.com', 'Person B');
    await live(async () => {
      for (let i = 0; i < 20; i++) await a.as.post('/me/friends', { code: `guess_${i}` }).expect(404);
      expect((await a.as.post('/me/friends', { code: b.user.referralCode }).expect(429)).body.reason).toBe('rate-limited');
      // Another account isn't held back by it.
      await b.as.post('/me/friends', { code: a.user.referralCode }).expect(201);
    });
    expect(await prisma.friendship.count()).toBe(1);
  });
});
