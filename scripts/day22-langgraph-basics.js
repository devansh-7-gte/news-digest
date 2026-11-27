// Day 22: learn StateGraph basics with a trivial, no-cycle 2-node graph
// before touching the real RAG pipeline. No DB, no Gemini call here —
// just nodes, edges, and state annotation in isolation.
//
// Run: npx tsx --env-file=.env --tsconfig jsconfig.json scripts/day22-langgraph-basics.js

import { StateGraph, START, END, Annotation } from '@langchain/langgraph';

// State annotation: defines the shape of the object passed between nodes,
// plus how each field merges when a node returns a partial update.
// Default reducer just overwrites the old value with the new one.
const GraphState = Annotation.Root({
  input: Annotation(),
  shouted: Annotation(),
  exclaimed: Annotation(),
});

// A node is just a function: (state) -> partial state update.
function shoutNode(state) {
  console.log('[shoutNode] received:', state.input);
  return { shouted: state.input.toUpperCase() };
}

function exclaimNode(state) {
  console.log('[exclaimNode] received:', state.shouted);
  return { exclaimed: `${state.shouted}!!!` };
}

async function main() {
  const graph = new StateGraph(GraphState)
    .addNode('shout', shoutNode)
    .addNode('exclaim', exclaimNode)
    .addEdge(START, 'shout')
    .addEdge('shout', 'exclaim')
    .addEdge('exclaim', END)
    .compile();

  const result = await graph.invoke({ input: 'hello langgraph' });
  console.log('\nFinal state:', result);

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
