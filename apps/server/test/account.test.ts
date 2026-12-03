import { describe, expect, it, vi } from 'vitest';

import { prisma } from '../src/db.js';
import { outbox } from '../src/services/mailer.js';
import { http, signIn } from './helpers.js';

// Moderation flags anything containing "nasty", and can be switched off to act as unreachable.
const moderation = vi.hoisted(() => ({ down: false }));
vi.mock('../src/services/ai.js', async (original) => ({
  ...(await original<typeof import('../src/services/ai.js')>()),
  openaiClient: () => ({
    moderations: {
      create: async ({ input }: { input: unknown }) => {
        if (moderation.down) throw new Error('moderation is down');
        return { results: [{ flagged: /nasty/i.test(JSON.stringify(input)) }] };
      },
    },
  }),
}));

describe('profile', () => {
  it('updates details and enforces unique, valid usernames', async () => {
    const { as } = await signIn();
    const { body } = await as
      .post('/me/profile', {
        name: 'Amara O.',
        username: 'Amara_Learns',
        school: 'Kings College',
        bio: 'Future doctor',
        photo: { kind: 'initials', color: '#FF7A93' },
      })
      .expect(200);
    expect(body.user).toMatchObject({
      name: 'Amara O.',
      username: 'amara_learns',
      school: 'Kings College',
      photo: { kind: 'initials', color: '#FF7A93' },
    });
    const other = await signIn({ email: 'b@example.com', metadata: { name: 'Bola' } });
    const taken = await other.as.post('/me/profile', { username: 'amara_learns' }).expect(409);
    expect(taken.body.reason).toBe('username-taken');
    await other.as.post('/me/profile', { username: 'no spaces' }).expect(400);
    await other.as.post('/me/profile', { bio: 'x'.repeat(161) }).expect(400);
    const cleared = await as.post('/me/profile', { username: '' }).expect(200);
    expect(cleared.body.user).not.toHaveProperty('username');
  });

  it('keeps contact details off names, usernames, bios and schools', async () => {
    const { as, sub } = await signIn();
    const refused = async (patch: object, reason: string) =>
      expect((await as.post('/me/profile', patch).expect(422)).body.reason, JSON.stringify(patch)).toBe(reason);
    await refused({ name: 'Ada 08091116264' }, 'contact-info');
    await refused({ name: 'Ada @ada_ig' }, 'contact-info');
    await refused({ bio: 'WhatsApp me on 0809 111 6264' }, 'contact-info');
    await refused({ bio: 'Call +234-809-111-6264 after school' }, 'contact-info');
    await refused({ bio: 'Write to ada.obi@example.com' }, 'contact-info');
    await refused({ bio: 'I am @ada_obi on insta' }, 'contact-info');
    await refused({ bio: 'See www.example.com or https://example.org/me' }, 'contact-info');
    await refused({ bio: 'My page is adaobi.com.ng' }, 'contact-info');
    await refused({ bio: 'Chat on t.me/adaobi' }, 'contact-info');
    await refused({ bio: 'Add my telegram: adaobi' }, 'contact-info');
    await refused({ school: 'Kings College, call 08091116264' }, 'contact-info');
    // Ordinary profiles are untouched: years, scores, decimals and short numbers aren't phone numbers.
    const fine = await as
      .post('/me/profile', { name: 'Ada Obi', username: 'ada_2009', school: 'Kings College, Lagos', bio: 'JSS3 2026. Scored 298/400. Pi is 3.14159265358979. I love maths!' })
      .expect(200);
    expect(fine.body.user).toMatchObject({ name: 'Ada Obi', username: 'ada_2009', bio: expect.stringContaining('Pi is') });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: sub } })).toMatchObject({ name: 'Ada Obi', school: 'Kings College, Lagos' });
  });

  it('keeps names that look like Knowzone staff off profiles', async () => {
    const { as } = await signIn();
    const refused = async (patch: object) => expect((await as.post('/me/profile', patch).expect(422)).body.reason, JSON.stringify(patch)).toBe('reserved');
    for (const name of ['Knowzone Support', 'Ada (Admin)', 'Official Ada', 'KNOW ZONE team', 'Kn0wzone Help', 'Moderator Tunde', 'Knowzone staff'])
      await refused({ name });
    for (const username of ['knowzone', 'kz_official', 'the_moderator1', 'kn0wz0ne_team', 'adm1n', 'support_desk', 'staff'])
      await refused({ username });
    // A school or a bio only can't claim to be Knowzone; "staff", "support" and "official" are ordinary words there.
    await refused({ bio: 'Official Knowzone account' });
    await refused({ school: 'Knowzone Academy' });
    const fine = await as
      .post('/me/profile', { name: 'Stafford Adminatu', username: 'stafford_09', school: 'University of Lagos Staff School', bio: 'I support Arsenal. Official class captain.' })
      .expect(200);
    expect(fine.body.user).toMatchObject({ name: 'Stafford Adminatu', username: 'stafford_09', school: 'University of Lagos Staff School' });
  });

  it('runs names and bios through moderation: names still save when it is down, bios wait', async () => {
    const { as, sub } = await signIn();
    const saved = () => prisma.user.findUniqueOrThrow({ where: { id: sub }, select: { name: true, username: true, school: true, bio: true } });
    for (const patch of [{ name: 'Nasty Name' }, { username: 'nasty_one' }, { school: 'Nasty School' }, { bio: 'Something nasty' }])
      expect((await as.post('/me/profile', patch).expect(422)).body.reason, JSON.stringify(patch)).toBe('blocked');
    await as.post('/me/profile', { name: 'Ada Obi', bio: 'Future doctor' }).expect(200);

    moderation.down = true;
    try {
      // A name, username or school is saved without the check (people must be able to fix their name)…
      await as.post('/me/profile', { name: 'Ada N. Obi', username: 'ada_obi', school: 'Kings College' }).expect(200);
      expect(await saved()).toMatchObject({ name: 'Ada N. Obi', username: 'ada_obi', school: 'Kings College' });
      // …but the filters that need no service still run…
      expect((await as.post('/me/profile', { name: 'Ada 08091116264' }).expect(422)).body.reason).toBe('contact-info');
      expect((await as.post('/me/profile', { name: 'Knowzone Admin' }).expect(422)).body.reason).toBe('reserved');
      // …and a new bio is not saved until it can be checked.
      expect((await as.post('/me/profile', { bio: 'Future surgeon' }).expect(503)).body.reason).toBe('moderation-unavailable');
      expect((await as.post('/me/profile', { name: 'Ada Obi', bio: 'Future surgeon' }).expect(503)).body.reason).toBe('moderation-unavailable');
      expect(await saved()).toMatchObject({ name: 'Ada N. Obi', bio: 'Future doctor' });
      // A bio that hasn't changed isn't checked again, so the rest of the profile can still be saved.
      await as.post('/me/profile', { name: 'Ada Obi', bio: 'Future doctor' }).expect(200);
      expect(await saved()).toMatchObject({ name: 'Ada Obi', bio: 'Future doctor' });
    } finally {
      moderation.down = false;
    }
  });
});

describe('settings and onboarding', () => {
  it('fills defaults from onboarding answers and merges partial updates', async () => {
    const { as } = await signIn();
    const saved = await as
      .post('/me/personalization', {
        learnerType: 'school',
        dailyMinutes: 30,
        subjects: ['Biology'],
        reminders: { time: '18:30', days: [1, 3], enabled: true },
      })
      .expect(200);
    expect(saved.body.user.dailyGoalMinutes).toBe(30);
    expect((await as.get('/me/personalization')).body.personalization.subjects).toEqual(['Biology']);
    const defaults = await as.get('/me/settings').expect(200);
    expect(defaults.body.settings.reminders[0]).toMatchObject({ time: '18:30', days: [1, 3] });
    expect(defaults.body.settings.privacy.improveAi).toBe(false);
    const patched = await as
      .post('/me/settings', { privacy: { profileVisibility: 'private' }, notifications: { push: false } })
      .expect(200);
    expect(patched.body.settings.privacy).toMatchObject({ profileVisibility: 'private', improveAi: false });
    expect(patched.body.settings.notifications).toMatchObject({ push: false, email: true });
    await as.post('/me/settings', { privacy: { profileVisibility: 'world' } }).expect(400);
  });

  it('makes teachers teachers when onboarding completes', async () => {
    const { as } = await signIn({ email: 't@example.com', metadata: { name: 'Mrs Bello' } });
    await as.post('/me/personalization', { learnerType: 'teacher' }).expect(200);
    const done = await as.post('/me/onboarding/complete').expect(200);
    expect(done.body.user).toMatchObject({ onboardingComplete: true, role: 'teacher' });
  });
});

describe('data export', () => {
  it('exports everything and can email it as an attachment', async () => {
    const { as } = await signIn();
    const { body } = await as.get('/me/export').expect(200);
    expect(Object.keys(body.export)).toEqual(
      expect.arrayContaining(['account', 'personalization', 'settings', 'connections', 'devices', 'coins', 'aiCredits', 'referralsSent']),
    );
    expect(body.export.aiCredits).toEqual([expect.objectContaining({ credits: 5, reason: 'welcome' })]);
    outbox.length = 0;
    await as.post('/me/export/email').expect(200);
    expect(outbox[0].attachments?.[0].filename).toBe('knowzone-data.json');
  });
});

describe('profile photo', () => {
  it('stores an uploaded photo in the database and serves it by its link (179)', async () => {
    const { token } = await signIn();
    const res = await http()
      .post('/me/photo')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from([0xff, 0xd8, 0xff, 0xd9]), { filename: 'me.jpg', contentType: 'image/jpeg' })
      .expect(200);
    const uri: string = res.body.user.photo.uri;
    expect(res.body.user.photo.kind).toBe('photo');
    expect(uri).toMatch(/\/users\/photos\/[\w-]{20,}$/);
    const path = uri.replace(/^https?:\/\/[^/]+/, '');
    expect((await http().get(path).expect(200)).headers['content-type']).toBe('image/jpeg');
    // A new photo replaces the old one, and the old link stops working.
    const again = await http()
      .post('/me/photo')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), { filename: 'me.png', contentType: 'image/png' })
      .expect(200);
    expect(again.body.user.photo.uri).not.toBe(uri);
    await http().get(path).expect(404);
    await http()
      .post('/me/photo')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('hi'), { filename: 'x.txt', contentType: 'text/plain' })
      .expect(415);
  });
});
