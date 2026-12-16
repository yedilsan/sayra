/**
 * Gives an existing account the ADMIN role, so it can sign in to the admin panel.
 * For local development and first setup; the API has no endpoint for this on purpose.
 *
 *   node scripts/make-admin.js --email you@example.com
 *   node scripts/make-admin.js --email you@example.com --revoke   # back to USER
 *
 * The role travels inside the access token, so the person has to sign in again
 * after the change. The script clears the stored refresh-token hash to force that.
 */
const { PrismaClient, Role } = require('@prisma/client');

const prisma = new PrismaClient();

function arg(flag) {
  const i = process.argv.indexOf(flag);
  return i === -1 ? null : process.argv[i + 1];
}

const email = arg('--email');
const revoke = process.argv.includes('--revoke');

async function main() {
  if (!email) {
    console.error('Usage: node scripts/make-admin.js --email <email> [--revoke]');
    process.exit(1);
  }

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } });
  if (!user) {
    console.error(`No user found for ${email}. Register in the app first, then run this again.`);
    process.exit(1);
  }

  const role = revoke ? Role.USER : Role.ADMIN;
  await prisma.user.update({
    where: { id: user.id },
    data: { role, refreshTokenHash: null },
  });

  console.log(`${user.email} is now ${role}. Sign in again to get a token with the new role.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
