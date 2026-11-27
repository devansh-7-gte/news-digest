// Day 18: standalone test of the generation chain against hand-built
// {query, chunks[]} fixtures — no real retrieval wired in yet. Confirms
// citation formatting and the "not enough coverage" refusal both work
// before Day 19 wires this to the real retrieve->rerank pipeline.
//
// Run: npx tsx --tsconfig jsconfig.json scripts/day18-test-generate.js

import { generateAnswer } from '@/lib/rag/generate';

const GROUNDED_CHUNKS = [
  {
    articleId: 'a1111111-0000-0000-0000-000000000001',
    title: 'Missile crater found deep inside Poland',
    content: 'Polish PM Donald Tusk said a 10-meter-wide crater near Tarnawa Kolonia was likely caused by a Russian missile during an attack on Lviv, Ukraine.',
  },
  {
    articleId: 'a2222222-0000-0000-0000-000000000002',
    title: 'NATO responds to Polish airspace incident',
    content: 'NATO allies condemned the incident and pledged to reinforce eastern-flank air defenses following the missile debris found in Poland.',
  },
];

async function main() {
  console.log('--- Test 1: grounded question, should cite both articles ---');
  const a1 = await generateAnswer('What happened in Poland and how did NATO react?', GROUNDED_CHUNKS);
  console.log(a1);

  console.log('\n--- Test 2: off-corpus question, no chunks retrieved ---');
  const a2 = await generateAnswer('What is the current price of gold?', []);
  console.log(a2);

  console.log('\n--- Test 3: grounded chunks but unrelated question (model should still refuse/hedge) ---');
  const a3 = await generateAnswer('Who won the last Super Bowl?', GROUNDED_CHUNKS);
  console.log(a3);

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
