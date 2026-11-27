import { prisma } from '@/lib/services/db';

async function main() {
  const article = await prisma.article.findFirst({
    where: { title: { contains: 'Missile that left crater' } },
    include: { chunks: true, summaries: true },
  });

  if (!article) {
    console.log('Article not found.');
    process.exit(0);
  }

  console.log('Article ID:', article.id);
  console.log('Has summaries:', !!article.summaries);
  console.log('Chunk count:', article.chunks.length);
  article.chunks.forEach((c) => {
    console.log(`  chunk ${c.chunkIndex}: embedding=${c.embedding ? 'present' : 'NULL'} content="${c.content.slice(0, 60)}"`);
  });

  const totalChunks = await prisma.articleChunk.count();
  const chunksWithEmbedding = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) FROM article_chunks WHERE embedding IS NOT NULL`
  );
  console.log('Total chunks in DB:', totalChunks);
  console.log('Chunks with embedding:', chunksWithEmbedding[0].count);

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
