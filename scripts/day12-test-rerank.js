// Day 12 exit check: full dense -> sparse -> fuse -> rerank chain, and see
// whether the cross-encoder meaningfully reshuffles the RRF order.
//
// Run: npx tsx --tsconfig jsconfig.json scripts/day12-test-rerank.js "<query>"

import { retrieveDense } from '@/lib/rag/retrieve-dense';
import { retrieveSparse } from '@/lib/rag/retrieve-sparse';
import { fuseResults } from '@/lib/rag/fuse';
import { rerankResults } from '@/lib/rag/rerank';

async function main() {
  const query = process.argv.slice(2).join(' ') || 'NBA free agency and trades';
  console.log(`Query: "${query}"\n`);

  const [dense, sparse] = await Promise.all([
    retrieveDense(query, 25),
    retrieveSparse(query, 25),
  ]);
  console.log(`Dense returned ${dense.length}, sparse returned ${sparse.length}.\n`);

  const fused = fuseResults(dense, sparse);

  console.log('--- Fused (RRF) order, top 8 ---');
  fused.slice(0, 8).forEach((r, i) => {
    console.log(`${i + 1}. rrfScore=${r.rrfScore.toFixed(5)}  [${r.sourceTier}] ${r.title}`);
  });

  console.log('\nReranking with cross-encoder (this loads a new model, first run downloads it)...\n');
  const reranked = await rerankResults(query, fused, 8);

  console.log('--- Reranked (cross-encoder) order, top 8 ---');
  reranked.forEach((r, i) => {
    console.log(`${i + 1}. rerankScore=${r.rerankScore.toFixed(5)}  (was RRF rank via rrfScore=${r.rrfScore.toFixed(5)})  [${r.sourceTier}] ${r.title}`);
  });

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
