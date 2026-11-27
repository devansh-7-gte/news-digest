import { ChatGroq } from '@langchain/groq';
import {
  ClassificationSchema,
  classifyPrompt,
  SummarySchema,
  summarizePrompt,
} from '@/lib/services/gemini-langchain';

// Groq fallback tier: same Zod schemas and prompts Gemini uses (imported,
// not duplicated, so the two providers are never answering a subtly
// different question), swapped in by llm-router.js only when Gemini's
// call fails with a quota/rate-limit error.

const MODEL_NAME = 'openai/gpt-oss-120b'; // llama-3.3-70b-versatile was retired from Groq's catalog

let modelPromise = null;
function getModel() {
  if (!modelPromise) {
    modelPromise = Promise.resolve(
      new ChatGroq({
        apiKey: process.env.GROQ_API_KEY,
        model: MODEL_NAME,
        temperature: 0,
      })
    );
  }
  return modelPromise;
}

export async function classifyArticleGroq(title, content, sourceDomain = null) {
  const model = await getModel();
  const structuredModel = model.withStructuredOutput(ClassificationSchema);
  const chain = classifyPrompt.pipe(structuredModel);

  const sourceHint = sourceDomain ? `Source Category: ${sourceDomain}\n` : '';

  return chain.invoke({
    sourceHint,
    title,
    content: content.slice(0, 400),
  });
}

export async function summarizeArticleGroq(title, content) {
  const model = await getModel();
  const structuredModel = model.withStructuredOutput(SummarySchema);
  const chain = summarizePrompt.pipe(structuredModel);

  return chain.invoke({
    title,
    content: content.slice(0, 500),
  });
}
