// Day 19: end-to-end retrieve->generate test against the real corpus.
// Run: npx tsx --env-file=.env --tsconfig jsconfig.json scripts/day19-test-answer.js

import { answerQuery } from '@/lib/rag/answer';

const QUESTIONS = process.argv[2]
  ? [process.argv.slice(2).join(' ')]
  : [
      'What is happening with the Russia-Ukraine conflict?',
      'What is the current price of gold?', // likely off-corpus
    ];

async function main() {
  for (const q of QUESTIONS) {
    console.log(`\n=== Q: ${q} ===`);
    const { answer, sources } = await answerQuery(q);
    console.log('Answer:', answer);
    console.log('Sources:', sources.map((s) => `${s.title} (score=${s.rerankScore.toFixed(2)})`));
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
