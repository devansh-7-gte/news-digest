import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { PromptTemplate } from '@langchain/core/prompts';
import { z } from 'zod';

// LangChain structured-output replacement for classifyArticle() in
// src/lib/services/gemini.js. Same inputs, same JSON shape the Classifier
// Agent already expects — the Zod schema takes over what used to be manual
// JSON.parse() + markdown-fence stripping, and Gemini returns matching
// typed output instead of free text to parse.

const MODEL_NAME = 'gemini-3.5-flash'; // confirmed working, see gemini.js MODEL_CHAIN note

let modelPromise = null;
function getModel() {
  if (!modelPromise) {
    modelPromise = Promise.resolve(
      new ChatGoogleGenerativeAI({
        apiKey: process.env.GEMINI_API_KEY,
        model: MODEL_NAME,
        temperature: 0,
      })
    );
  }
  return modelPromise;
}

export const ClassificationSchema = z.object({
  domain: z.enum(['finance', 'technology', 'health', 'politics', 'sports']),
  subTopics: z.array(z.string()).describe('2-3 micro-tags, e.g. ["AI", "SaaS"]'),
  sentiment: z.number().min(-1).max(1).describe('-1.0 (very negative/bearish) to 1.0 (very positive/bullish)'),
  keywords: z.array(z.string()).describe('3-5 key entity tags for searching'),
});

// Exported so groq-langchain.js's fallback calls see the exact same prompt
// the primary Gemini call does — no drift between providers.
export const classifyPrompt = PromptTemplate.fromTemplate(
  `Classify this news article.

{sourceHint}Title: {title}
Content: {content}`
);

/**
 * Classify an article into domain, topics, sentiment — LangChain structured
 * output version. Same signature and return shape as classifyArticle() in
 * gemini.js, so it's a drop-in replacement for the Classifier Agent.
 */
export async function classifyArticleLangChain(title, content, sourceDomain = null) {
  const model = await getModel();
  const structuredModel = model.withStructuredOutput(ClassificationSchema);
  const chain = classifyPrompt.pipe(structuredModel);

  const sourceHint = sourceDomain ? `Source Category: ${sourceDomain}\n` : '';

  const result = await chain.invoke({
    sourceHint,
    title,
    content: content.slice(0, 400), // same cap classifyArticle() enforces
  });

  return result;
}

export const SummarySchema = z.object({
  brief: z.string().describe('1-2 sentence core takeaway for ultra-fast reading'),
  medium: z.string().describe('Concise 1-paragraph synthesis'),
  detailed: z.string().describe('Comprehensive multi-paragraph analysis with context'),
  keyPoints: z.array(z.string()).describe('3-5 bullet points covering vital metrics, quotes, and conclusions'),
});

export const summarizePrompt = PromptTemplate.fromTemplate(
  `Summarize this news article.

Title: {title}
Content: {content}`
);

/**
 * Generate multi-tier summaries for an article — LangChain structured
 * output version. Same signature and return shape ({brief, medium, detailed,
 * keyPoints}) as summarizeArticle() in gemini.js, so it's a drop-in
 * replacement for the Summarizer Agent (which maps these onto
 * summaryBrief/summaryMedium/summaryDetailed itself).
 */
export async function summarizeArticleLangChain(title, content) {
 const model = await getModel();
 const structuredModel = model.withStructuredOutput(SummarySchema);
 const chain = summarizePrompt.pipe(structuredModel);

  const result = await chain.invoke({
    title,
    content: content.slice(0, 500), // same cap summarizeArticle() enforces
  });
  return result;
}
