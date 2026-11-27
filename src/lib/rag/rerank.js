import { AutoTokenizer, AutoModelForSequenceClassification } from '@xenova/transformers';

// Cross-encoder reranking: unlike retrieve-dense.js (which embeds query and
// chunk SEPARATELY, then compares two fixed vectors), a cross-encoder feeds
// the query and ONE candidate chunk together as a single joint input and
// outputs one relevance score for that pair. More accurate, far more
// expensive per comparison — which is why this only runs on the already-
// narrowed fused top-25, not the whole corpus (RAG doc §3.4).
//
// IMPORTANT: this model (sentence-transformers' CrossEncoder format) outputs
// a single raw regression logit, num_labels=1 — NOT a 2-class distribution.
// The high-level `pipeline('text-classification', ...)` wrapper applies
// softmax to normalize scores, but softmax over a single value is always
// exactly 1.0 regardless of the underlying logit — it silently destroys all
// signal. Confirmed by direct test: pipeline() returned {score: 1} for both
// a highly relevant and a totally irrelevant pair. Loading the tokenizer
// and model directly and reading the raw logit avoids this entirely.

const MODEL_NAME = 'Xenova/ms-marco-MiniLM-L-6-v2';
let tokenizerPromise = null;
let modelPromise = null;
function getTokenizer() {
  if (!tokenizerPromise) tokenizerPromise = AutoTokenizer.from_pretrained(MODEL_NAME);
  return tokenizerPromise;
}
function getModel() {
  if (!modelPromise) modelPromise = AutoModelForSequenceClassification.from_pretrained(MODEL_NAME);
  return modelPromise;
}

/**
 * @param {string} queryText
 * @param {Array<{chunkId: string, content: string}>} fusedResults - output of fuseResults()
 * @param {number} topN - default 8 (RAG doc §3.4: "final top-5-8 passed to the LLM")
 * @returns {Promise<Array<{..., rerankScore: number}>>} fusedResults re-sorted by cross-encoder score, sliced to topN
 */
export async function rerankResults(queryText, fusedResults, topN = 8) {
  if (fusedResults.length === 0) return [];

  const [tokenizer, model] = await Promise.all([getTokenizer(), getModel()]);

  const scored = [];
  for (const chunk of fusedResults) {
    const inputs = tokenizer(queryText, { text_pair: chunk.content, padding: true, truncation: true });
    const { logits } = await model(inputs);
    // Raw logit, unbounded, higher = more relevant. Do NOT softmax a
    // single-value output — see note above.
    scored.push({ ...chunk, rerankScore: logits.data[0] });
  }

  scored.sort((a, b) => b.rerankScore - a.rerankScore);
  return scored.slice(0, topN);
}
