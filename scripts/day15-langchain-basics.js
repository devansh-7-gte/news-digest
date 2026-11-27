// Day 15: three LangChain concepts, in isolation, before touching any real
// agent. This is deliberately throwaway — Day 16 is where this gets applied
// to the real Classifier Agent.
//
// Concept 1: PromptTemplate — a reusable prompt with variable slots.
// Concept 2: LCEL piping (.pipe()) — chaining a prompt -> a model as one
//   callable unit, instead of manually formatting a string and calling the
//   model separately.
// Concept 3: .withStructuredOutput(zodSchema) — the model returns a typed
//   JS object matching your schema, not a raw string you have to parse.
//
// Run: npx tsx --tsconfig jsconfig.json scripts/day15-langchain-basics.js

import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());

import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { PromptTemplate } from '@langchain/core/prompts';
import { z } from 'zod';

async function main() {
  const model = new ChatGoogleGenerativeAI({
    apiKey: process.env.GEMINI_API_KEY,
    model: 'gemini-3.5-flash',
    temperature: 0,
  });

  console.log('--- Concept 1: PromptTemplate ---');
  const prompt = PromptTemplate.fromTemplate(
    'Classify the primary domain of this news headline in one word (technology/finance/health/politics/sports): "{headline}"'
  );
  const formatted = await prompt.format({ headline: 'Fed raises interest rates by 0.25%' });
  console.log('Formatted prompt:', formatted);

  console.log('\n--- Concept 2: LCEL piping (prompt.pipe(model)) ---');
  const chain = prompt.pipe(model);
  const result = await chain.invoke({ headline: 'Fed raises interest rates by 0.25%' });
  console.log('Raw model response (just a string, same as calling Gemini directly):', result.content);

  console.log('\n--- Concept 3: structured output via Zod schema ---');
  const ClassificationSchema = z.object({
    domain: z.enum(['technology', 'finance', 'health', 'politics', 'sports']),
    sentiment: z.number().min(-1).max(1).describe('Sentiment from -1 (very negative) to 1 (very positive)'),
    keywords: z.array(z.string()).describe('3-5 key entity tags'),
  });

  const structuredModel = model.withStructuredOutput(ClassificationSchema);
  const structuredPrompt = PromptTemplate.fromTemplate(
    'Classify this news headline: "{headline}"'
  );
  const structuredChain = structuredPrompt.pipe(structuredModel);
  const structuredResult = await structuredChain.invoke({ headline: 'Fed raises interest rates by 0.25%' });

  console.log('Structured result (a real typed object, not a string to parse):');
  console.log(structuredResult);
  console.log('typeof domain:', typeof structuredResult.domain);
  console.log('typeof sentiment:', typeof structuredResult.sentiment);
  console.log('Array.isArray(keywords):', Array.isArray(structuredResult.keywords));

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
