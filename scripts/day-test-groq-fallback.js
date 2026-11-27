// Verifies the Gemini->Groq rotation mechanism added in llm-router.js:
// 1. Groq itself authenticates and returns correctly-shaped structured
//    output (classify + summarize), independent of Gemini.
// 2. withGeminiFallbackTagged actually switches to Groq when the Gemini
//    call throws a quota-shaped error, and reports provider: 'groq'.
// 3. withGeminiFallbackTagged does NOT fall back on a non-quota error —
//    it should rethrow untouched.
//
// Run: npx tsx --env-file=.env --tsconfig jsconfig.json scripts/day-test-groq-fallback.js

import { classifyArticleGroq, summarizeArticleGroq } from '@/lib/services/groq-langchain';
import { withGeminiFallbackTagged } from '@/lib/services/llm-router';

const TITLE = 'Missile that left crater deep inside Poland was probably Russian - Polish PM';
const CONTENT = 'Polish PM Donald Tusk said a 10-meter-wide crater near Tarnawa Kolonia was likely caused by a Russian missile during an attack on Lviv, Ukraine.';

async function main() {
  console.log('--- Test 1: classifyArticleGroq directly ---');
  const classification = await classifyArticleGroq(TITLE, CONTENT, 'politics');
  console.log(classification);

  console.log('\n--- Test 2: summarizeArticleGroq directly ---');
  const summary = await summarizeArticleGroq(TITLE, CONTENT);
  console.log(summary);

  console.log('\n--- Test 3: router falls back to Groq on a simulated quota error ---');
  const quotaErr = new Error('[429 Too Many Requests] You exceeded your current quota');
  quotaErr.status = 429;
  const { result, provider } = await withGeminiFallbackTagged(
    async () => { throw quotaErr; },
    async () => summarizeArticleGroq(TITLE, CONTENT),
    'test-quota-fallback'
  );
  console.log('provider used:', provider);
  console.log('result:', result);

  console.log('\n--- Test 4: router does NOT fall back on a non-quota error ---');
  const otherErr = new Error('some unrelated network error');
  try {
    await withGeminiFallbackTagged(
      async () => { throw otherErr; },
      async () => summarizeArticleGroq(TITLE, CONTENT),
      'test-non-quota'
    );
    console.log('FAIL: expected this to throw, but it did not');
  } catch (err) {
    console.log('Correctly rethrew without calling Groq:', err.message === otherErr.message);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
