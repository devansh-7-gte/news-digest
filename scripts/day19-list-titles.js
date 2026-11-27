import { prisma } from '@/lib/services/db';

async function main() {
  const rows = await prisma.article.findMany({
    select: { title: true },
    take: 25,
    orderBy: { createdAt: 'desc' },
  });
  rows.forEach((r) => console.log(r.title));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
