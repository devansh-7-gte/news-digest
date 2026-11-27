// Day 16: confirm the REAL ClassifierAgent (not just the gemini-langchain.js
// service in isolation) works end-to-end after swapping its import to
// classifyArticleLangChain.
//
// Run: npx tsx --tsconfig jsconfig.json scripts/day16-test-classifier-agent.js

import { runClassifierAgent } from '@/lib/agents/classifier';

async function main() {
  const classified = await runClassifierAgent(3);
  console.log(`\nClassified ${classified.length} articles:`);
  classified.forEach((a) => {
    console.log(`  [${a.domain}] sentiment=${a.sentiment}  "${a.title.slice(0, 60)}"`);
  });
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
