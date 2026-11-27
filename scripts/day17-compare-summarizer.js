// Day 17 exit check: run the old raw-SDK summarizer and the new LangChain
// structured-output summarizer on the SAME real articles, side by side.
// LLM phrasing varies even at temperature=0, so this checks for PARITY in
// shape/length/coverage, not exact text match.
//
// Run: npx tsx --tsconfig jsconfig.json scripts/day17-compare-summarizer.js [count]

import { prisma } from '@/lib/services/db';
import { summarizeArticle } from '@/lib/services/gemini';
import { summarizeArticleLangChain } from '@/lib/services/gemini-langchain';

async function main() {
  const count = parseInt(process.argv[2] || '5', 10);

  // Use articles that already have a RawArticle with real content, regardless
  // of whether they already have a summary — we're not touching the DB here.
  const articles = await prisma.article.findMany({
    include: { rawArticle: true },
    take: count,
    orderBy: { createdAt: 'desc' },
  });

  console.log(`Comparing on ${articles.length} real articles.\n`);

  let comparable = 0;
  let briefLenDiffs = [];
  let keyPointCountDiffs = [];

  for (const article of articles) {
    const content = article.rawArticle?.rawContent && article.rawArticle.rawContent.length > 50
      ? article.rawArticle.rawContent.slice(0, 500)
      : article.title;

    let oldResult, newResult, oldError, newError;
    try {
      oldResult = await summarizeArticle(article.title, content);
    } catch (e) {
      oldError = e.message;
    }
    try {
      newResult = await summarizeArticleLangChain(article.title, content);
    } catch (e) {
      newError = e.message;
    }

    console.log(`"${article.title.slice(0, 60)}"`);
    if (oldError) console.log(`  OLD error: ${oldError}`);
    else console.log(`  OLD brief: "${oldResult.brief}"  (keyPoints: ${oldResult.keyPoints?.length})`);
    if (newError) console.log(`  NEW error: ${newError}`);
    else console.log(`  NEW brief: "${newResult.brief}"  (keyPoints: ${newResult.keyPoints?.length})`);

    if (oldResult && newResult) {
      comparable++;
      briefLenDiffs.push(Math.abs(oldResult.brief.length - newResult.brief.length));
      keyPointCountDiffs.push(Math.abs((oldResult.keyPoints?.length || 0) - (newResult.keyPoints?.length || 0)));
    }
    console.log('');
  }

  console.log(`--- Summary ---`);
  console.log(`Comparable pairs: ${comparable}/${articles.length}`);
  if (briefLenDiffs.length > 0) {
    const avgLenDiff = briefLenDiffs.reduce((a, b) => a + b, 0) / briefLenDiffs.length;
    const avgKpDiff = keyPointCountDiffs.reduce((a, b) => a + b, 0) / keyPointCountDiffs.length;
    console.log(`Average |brief length diff|: ${avgLenDiff.toFixed(1)} chars`);
    console.log(`Average |keyPoints count diff|: ${avgKpDiff.toFixed(1)}`);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
