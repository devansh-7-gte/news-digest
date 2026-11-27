import { retrieveDense } from '@/lib/rag/retrieve-dense';
import { retrieveSparse } from '@/lib/rag/retrieve-sparse';
import { fuseResults } from '@/lib/rag/fuse';
import { rerankResults } from '@/lib/rag/rerank';
import { generateAnswer } from '@/lib/rag/generate';

// Day 19: end-to-end retrieve -> generate. Wires Week 2's hybrid retrieval
// (dense + sparse -> RRF fuse -> cross-encoder rerank) into Day 18's
// generation chain. Single entry point for /api/rag/query (Day 20-21).

/**
 * @param {string} query
 * @param {object} [options]
 * @param {number} [options.topK] - candidate pool size for dense/sparse (default 25)
 * @param {number} [options.topN] - chunks passed to the LLM after reranking (default 8)
 * @returns {Promise<{answer: string, sources: Array<{chunkId, articleId, title, rerankScore}>}>}
 */
export async function answerQuery(query, { topK = 25, topN = 8 } = {}) {
  const [dense, sparse] = await Promise.all([
    retrieveDense(query, topK),
    retrieveSparse(query, topK),
  ]);

  const fused = fuseResults(dense, sparse);
  const reranked = await rerankResults(query, fused, topN);

  const answer = await generateAnswer(query, reranked);

  return {
    answer,
    sources: reranked.map(({ chunkId, articleId, title, rerankScore }) => ({
      chunkId,
      articleId,
      title,
      rerankScore,
    })),
  };
}
