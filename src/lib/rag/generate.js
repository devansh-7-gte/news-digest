import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { ChatGroq } from '@langchain/groq';
import { PromptTemplate } from '@langchain/core/prompts';
import { withGeminiFallback } from '@/lib/services/llm-router';

// Day 18: generation chain (RAG doc §3.5). Strict prompt — answer only from
// the provided chunks, cite article_id inline, refuse to hallucinate when
// coverage is thin. Takes {query, chunks[]} -> cited answer string.
//
// Falls back to Groq (same prompt) when Gemini's quota is exhausted — see
// src/lib/services/llm-router.js for the rotation mechanism.

const GEMINI_MODEL_NAME = 'gemini-3.5-flash';
const GROQ_MODEL_NAME = 'openai/gpt-oss-120b'; // llama-3.3-70b-versatile was retired from Groq's catalog

let geminiModelPromise = null;
function getGeminiModel() {
  if (!geminiModelPromise) {
    geminiModelPromise = Promise.resolve(
      new ChatGoogleGenerativeAI({
        apiKey: process.env.GEMINI_API_KEY,
        model: GEMINI_MODEL_NAME,
        temperature: 0,
      })
    );
  }
  return geminiModelPromise;
}

let groqModelPromise = null;
function getGroqModel() {
  if (!groqModelPromise) {
    groqModelPromise = Promise.resolve(
      new ChatGroq({
        apiKey: process.env.GROQ_API_KEY,
        model: GROQ_MODEL_NAME,
        temperature: 0,
      })
    );
  }
  return groqModelPromise;
}

const generatePrompt = PromptTemplate.fromTemplate(
  `You are a news assistant. Answer the question using ONLY the context chunks below — never use outside knowledge.

Rules:
- Every claim must cite the chunk(s) it came from, inline, like [article:{{article_id}}].
- If the context does not contain enough information to answer, respond exactly with: "Not enough recent coverage to answer this." Do not guess or fill gaps with outside knowledge.
- Be concise and direct.

Context chunks:
{context}

Question: {query}

Answer:`
);

function formatChunks(chunks) {
  return chunks
    .map((c) => `[article:${c.articleId}] ${c.title}\n${c.content}`)
    .join('\n\n---\n\n');
}

/**
 * @param {string} query
 * @param {Array<{articleId: string, title: string, content: string}>} chunks
 * @returns {Promise<string>} cited answer, or the fixed "not enough coverage" string
 */
export async function generateAnswer(query, chunks) {
  if (!chunks || chunks.length === 0) {
    return 'Not enough recent coverage to answer this.';
  }

  const context = formatChunks(chunks);

  const result = await withGeminiFallback(
    async () => {
      const model = await getGeminiModel();
      return generatePrompt.pipe(model).invoke({ query, context });
    },
    async () => {
      const model = await getGroqModel();
      return generatePrompt.pipe(model).invoke({ query, context });
    },
    'generate'
  );

  return result.content;
}
