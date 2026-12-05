/**
 * Grant AI credits to an account by email (for testing, or a goodwill top-up).
 *
 *   npx tsx scripts/grant-credits.ts <email> <amount>
 *
 * It adds <amount> to the user's aiCredits and records a CreditEntry so the change is auditable.
 * Run it the same way as migrations, with DATABASE_URL pointing at the target database.
 */
import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient();

async function main() {
  const [email, amountArg] = process.argv.slice(2);
  const amount = Number(amountArg);
  if (!email || !Number.isInteger(amount) || amount === 0) {
    console.error('Usage: npx tsx scripts/grant-credits.ts <email> <amount>');
    process.exit(1);
  }

  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true, aiCredits: true } });
  if (!user) {
    console.error(`No account found for ${email}. Check the email, or sign up first.`);
    process.exit(1);
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      aiCredits: { increment: amount },
      creditEntries: { create: { credits: amount, reason: 'grant' } },
    },
    select: { aiCredits: true },
  });

  console.log(`${email}: ${user.aiCredits} -> ${updated.aiCredits} credits (added ${amount}).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
