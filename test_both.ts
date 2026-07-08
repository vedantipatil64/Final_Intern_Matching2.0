import { PrismaClient } from '@prisma/client';

async function testUrl(url: string) {
  console.log('Testing URL:', url);
  const prisma = new PrismaClient({
    datasources: {
      db: { url }
    }
  });
  try {
    const count = await prisma.intern.count();
    console.log(`-> SUCCESS: count = ${count}`);
  } catch (err: any) {
    console.log(`-> FAILED: ${err.message.split('\n')[0]}`);
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  await testUrl('file:/home/ubuntu/Downloads/intern-final-eval-and-matching-main/prisma/dev.db');
  await testUrl('file:/home/ubuntu/Downloads/intern-final-eval-and-matching-main/prisma/prisma/dev.db');
}

main();
