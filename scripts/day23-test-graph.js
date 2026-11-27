// Day 23: confirm the new LangGraph graph (graph.js) produces the same
// answers the plain function (answer.js) already does on real corpus data.
//
// Run: npx tsx --env-file=.env --tsconfig jsconfig.json scripts/day23-test-graph.js

import { answerQuery } from '@/lib/rag/answer';
import { answerQueryGraph } from '@/lib/rag/graph';

const QUESTIONS = process.argv[2]
  ? [process.argv.slice(2).join(' ')]
  : [
      'What happened with the missile crater found in Poland?',
      'What is the current price of gold?', // off-corpus, should refuse
    ];

async function main() {
  for (const q of QUESTIONS) {
    console.log(`\n=== Q: ${q} ===`);

    const plain = await answerQuery(q);
    console.log('\n[Plain function answer.js]');
    console.log(plain.answer);
    console.log('Top source:', plain.sources[0]?.title, plain.sources[0]?.rerankScore?.toFixed(2));

    const graph = await answerQueryGraph(q);
    console.log('\n[LangGraph graph.js]');
    console.log(graph.answer);
    console.log('Top source:', graph.sources[0]?.title, graph.sources[0]?.rerankScore?.toFixed(2));

    const sameTopSource = plain.sources[0]?.chunkId === graph.sources[0]?.chunkId;
    console.log(`\nSame top-ranked source chunk: ${sameTopSource}`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
