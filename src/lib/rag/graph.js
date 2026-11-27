import { StateGraph, START, END, Annotation } from '@langchain/langgraph';
import { retrieveDense } from '@/lib/rag/retrieve-dense';
import { retrieveSparse } from '@/lib/rag/retrieve-sparse';
import { fuseResults } from '@/lib/rag/fuse';
import { rerankResults } from '@/lib/rag/rerank';
import { generateAnswer } from '@/lib/rag/generate';

// Day 23: the same retrieve->rerank->generate pipeline as answer.js,
// wrapped as a LINEAR LangGraph graph (no conditional edges, no loop yet —
// that's Day 24's "grade"/"critique" nodes). Deliverable here is purely
// plumbing: prove the graph produces the same answers the plain function
// already does, so Day 24 has a working baseline to add retries onto.

const DEFAULT_TOP_K = 25;
const DEFAULT_TOP_N = 8;

const GraphState = Annotation.Root({
  query: Annotation(),
  topK: Annotation(),
  topN: Annotation(),
  needsDecomposition: Annotation(),
  dense: Annotation(),
  sparse: Annotation(),
  fused: Annotation(),
  reranked: Annotation(),
  answer: Annotation(),
  sources: Annotation(),
});

// Not acted on yet (no branching until Day 24) — this node exists now so
// the graph's shape already matches the plan's "classify -> retrieve ->
// rerank -> generate" description before any conditional logic is added.
function classifyNode(state) {
  const needsDecomposition = state.query.split(/\band\b|[?]{2,}/i).length > 1;
  return { needsDecomposition };
}

async function retrieveNode(state) {
  const topK = state.topK ?? DEFAULT_TOP_K;
  const [dense, sparse] = await Promise.all([
    retrieveDense(state.query, topK),
    retrieveSparse(state.query, topK),
  ]);
  const fused = fuseResults(dense, sparse);
  return { dense, sparse, fused };
}

async function rerankNode(state) {
  const topN = state.topN ?? DEFAULT_TOP_N;
  const reranked = await rerankResults(state.query, state.fused, topN);
  return { reranked };
}

async function generateNode(state) {
  const answer = await generateAnswer(state.query, state.reranked);
  const sources = state.reranked.map(({ chunkId, articleId, title, rerankScore }) => ({
    chunkId,
    articleId,
    title,
    rerankScore,
  }));
  return { answer, sources };
}

let compiledGraph = null;
function getGraph() {
  if (!compiledGraph) {
    compiledGraph = new StateGraph(GraphState)
      .addNode('classify', classifyNode)
      .addNode('retrieve', retrieveNode)
      .addNode('rerank', rerankNode)
      .addNode('generate', generateNode)
      .addEdge(START, 'classify')
      .addEdge('classify', 'retrieve')
      .addEdge('retrieve', 'rerank')
      .addEdge('rerank', 'generate')
      .addEdge('generate', END)
      .compile();
  }
  return compiledGraph;
}

/**
 * @param {string} query
 * @param {object} [options]
 * @param {number} [options.topK]
 * @param {number} [options.topN]
 * @returns {Promise<{answer: string, sources: Array}>}
 */
export async function answerQueryGraph(query, { topK = DEFAULT_TOP_K, topN = DEFAULT_TOP_N } = {}) {
  const graph = getGraph();
  const result = await graph.invoke({ query, topK, topN });
  return { answer: result.answer, sources: result.sources };
}
