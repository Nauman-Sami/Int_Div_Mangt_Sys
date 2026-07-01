// Creates the first ADMIN account so you can log in the very first time.
// Credentials come from .env (ADMIN_USERNAME / ADMIN_PASSWORD).
// Safe to run multiple times: it will not create a duplicate admin.
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  const fullName = process.env.ADMIN_FULLNAME || 'System Administrator';

  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    console.log(`✓ Admin "${username}" already exists — skipping.`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.create({
    data: { username, passwordHash, fullName, role: 'ADMIN', isActive: true },
  });

  console.log('✓ Admin account created:');
  console.log(`    username: ${username}`);
  console.log(`    password: ${password}`);
  console.log('  ⚠️  Log in and change this password before real use.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
