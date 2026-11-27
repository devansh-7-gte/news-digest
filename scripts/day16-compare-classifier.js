// Day 16 exit check: run the old raw-SDK classifier and the new LangChain
// structured-output classifier on the SAME real articles, side by side.
// This has to show parity before classifier.js gets switched over — a
// refactor that silently changes classification behavior is not safe.
//
// Run: npx tsx --tsconfig jsconfig.json scripts/day16-compare-classifier.js [count]

import { prisma } from '@/lib/services/db';
import { classifyArticle } from '@/lib/services/gemini';
import { classifyArticleLangChain } from '@/lib/services/gemini-langchain';

async function main() {
  const count = parseInt(process.argv[2] || '10', 10);

  // Use already-processed raw articles so we have real titles/content to
  // feed both classifiers without disturbing the actual isProcessed queue.
  const rawArticles = await prisma.rawArticle.findMany({
    where: { isProcessed: true },
    include: { source: true },
    take: count,
    orderBy: { fetchedAt: 'desc' },
  });

  console.log(`Comparing on ${rawArticles.length} real raw articles.\n`);

  let domainMatches = 0;
  let sentimentDiffs = [];

  for (const raw of rawArticles) {
    const content = raw.rawContent && raw.rawContent.length > 50 ? raw.rawContent.slice(0, 400) : raw.title;
    const sourceDomain = raw.source?.domain || null;

    let oldResult, newResult, oldError, newError;
    try {
      oldResult = await classifyArticle(raw.title, content, sourceDomain);
    } catch (e) {
      oldError = e.message;
    }
    try {
      newResult = await classifyArticleLangChain(raw.title, content, sourceDomain);
    } catch (e) {
      newError = e.message;
    }

    console.log(`"${raw.title.slice(0, 60)}"`);
    if (oldError) console.log(`  OLD error: ${oldError}`);
    else console.log(`  OLD: domain=${oldResult.domain}  sentiment=${oldResult.sentiment}  keywords=${JSON.stringify(oldResult.keywords)}`);
    if (newError) console.log(`  NEW error: ${newError}`);
    else console.log(`  NEW: domain=${newResult.domain}  sentiment=${newResult.sentiment}  keywords=${JSON.stringify(newResult.keywords)}`);

    if (oldResult && newResult) {
      if (oldResult.domain === newResult.domain) domainMatches++;
      sentimentDiffs.push(Math.abs(oldResult.sentiment - newResult.sentiment));
    }
    console.log('');
  }

  const comparable = rawArticles.length;
  console.log(`--- Summary ---`);
  console.log(`Domain agreement: ${domainMatches}/${comparable}`);
  if (sentimentDiffs.length > 0) {
    const avgDiff = sentimentDiffs.reduce((a, b) => a + b, 0) / sentimentDiffs.length;
    console.log(`Average |sentiment diff|: ${avgDiff.toFixed(3)}`);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
