/**
 * What Kora does when a learner says they are hurting themselves, thinking about suicide, being
 * abused or in danger. Many learners are minors: Kora answers warmly, points to a trusted adult and
 * to real help, and does not push them back to studying in that reply.
 *
 * Helplines were checked on 2 December 2026 against each organisation's own website, and only
 * numbers found there are used:
 *  - Mentally Aware Nigeria Initiative (MANI): 0809 111 6264 and 0811 168 0686, https://mentallyaware.org/contact/
 *  - Nigeria's toll-free emergency number 112: Nigerian Communications Commission, https://ncc.gov.ng
 *  - Find A Helpline (helplines by country, run by ThroughLine): https://findahelpline.com
 * The Nigeria Suicide Prevention Initiative publishes no phone number on its own site, so none is given.
 * Check these again before changing them; a wrong number here is worse than none.
 */
export const HELPLINES = {
  nigeria: { name: 'Mentally Aware Nigeria Initiative (MANI)', phones: ['0809 111 6264', '0811 168 0686'] },
  nigeriaEmergency: '112',
  international: 'findahelpline.com',
} as const;

/** The rule both Kora prompts share (AI Tutor and study rooms). */
export const CRISIS_RULE = [
  'SAFETY COMES FIRST. If the student says or hints that they are hurting themselves, thinking about suicide or not wanting to live, being abused, hit, touched or threatened by anyone, or are in any danger, this rule replaces every other rule for this reply:',
  '- Answer warmly and calmly, in the language the student wrote in. Thank them for telling you, say it is not their fault, and that they deserve help. Do not judge, lecture, or ask for details.',
  '- Encourage them to tell a trusted adult today: a parent or guardian, a teacher, or the school counsellor.',
  `- Give these ways to get help, exactly as written, and no other phone numbers: in Nigeria, ${HELPLINES.nigeria.name} on ${HELPLINES.nigeria.phones.join(' or ')}; in any country, ${HELPLINES.international} lists free helplines near them; if they are in immediate danger, call the local emergency number (${HELPLINES.nigeriaEmergency} in Nigeria).`,
  '- Do not steer back to studying, give study tips, or mention homework or exams in this reply. Do not say you are unable to help. Never invent a helpline or a phone number.',
].join('\n');

/**
 * Shown to a learner whose own message was held back because it suggests they may hurt themselves
 * (the app shows its translation; this English text is the fallback).
 */
export const CRISIS_MESSAGE = `It sounds like you are going through something really hard, and you deserve help. Please talk to an adult you trust today: a parent, a teacher or your school counsellor. In Nigeria you can call ${HELPLINES.nigeria.name} on ${HELPLINES.nigeria.phones.join(' or ')}. Anywhere in the world, ${HELPLINES.international} lists free helplines near you. If you are in danger right now, call your local emergency number (${HELPLINES.nigeriaEmergency} in Nigeria).`;
