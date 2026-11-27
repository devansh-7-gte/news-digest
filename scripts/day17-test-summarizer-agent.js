// Day 17: confirm the REAL SummarizerAgent (not just the gemini-langchain.js
// service in isolation) works end-to-end after swapping its import to
// summarizeArticleLangChain.
//
// Run: npx tsx --tsconfig jsconfig.json scripts/day17-test-summarizer-agent.js

import { runSummarizerAgent } from '@/lib/agents/summarizer';

async function main() {
  const summarized = await runSummarizerAgent(3);
  console.log(`\nSummarized ${summarized.length} articles:`);
  summarized.forEach((s) => {
    console.log(`  modelUsed=${s.modelUsed}  brief="${s.summaryBrief.slice(0, 60)}"`);
  });
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
