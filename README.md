# SwiftIQ

Autonomous AI news intelligence and digest service, built on Next.js. SwiftIQ scrapes news from configured sources, classifies and summarizes each article with an LLM, and sends personalized email digests based on each user's subscribed domains. A hybrid-retrieval RAG layer sits on top, letting users ask natural-language questions and get cited answers grounded in the article corpus instead of just reading a feed.

## How it works

**Ingestion pipeline** (`src/lib/agents/`, run via cron routes under `src/app/api/cron/`):

1. **Scraper** — pulls raw articles from configured sources into `raw_articles`.
2. **Classifier** — tags each article with domain, sub-topics, sentiment, and keywords.
3. **Summarizer** — generates brief / medium / detailed summaries plus key points.
4. **Chunker + Embedder** — splits summaries into token-bounded chunks and embeds them (`@xenova/transformers`, in-process, no external embedding API) for retrieval.
5. **Digest generator / emailer** — assembles and sends personalized digests (Resend) based on user subscriptions.

**LLM calls rotate through three tiers** to stay resilient against free-tier rate limits (`src/lib/services/llm-router.js`):

- **Gemini** (`gemini-3.5-flash`, via LangChain structured output) — primary.
- **Groq** (`openai/gpt-oss-120b`) — automatic fallback, triggered only on a detected quota/429 error, not on arbitrary failures.
- **Offline fallback** — keyword-based classification / extractive summarization, used only if both LLM providers are unavailable, so the pipeline never fully stalls.

**RAG layer** (`src/lib/rag/`): hybrid retrieval over the embedded article chunks —

- Dense retrieval via `pgvector` cosine similarity (HNSW-indexed).
- Sparse retrieval via Postgres full-text search (`tsvector`/`ts_rank`).
- Fused by Reciprocal Rank Fusion, then re-ordered by a cross-encoder reranker (`Xenova/ms-marco-MiniLM-L-6-v2`).
- Answered by a LangChain generation chain that cites `article_id` inline and refuses to answer when corpus coverage is too thin, rather than hallucinating.
- Exposed at `POST /api/rag/query`, and also available as a LangGraph `StateGraph` pipeline (`src/lib/rag/graph.js`) — the basis for an upcoming agentic retry/self-check loop and conversational memory.

## RAG & chat model

SwiftIQ doesn't just summarize articles — it can answer natural-language questions about the whole corpus, with every claim traceable back to a specific article instead of being asserted from the model's own training knowledge.

### Retrieval: why hybrid, not just vector search

A pure embedding search misses exact-match terms (tickers, names, numbers) that don't cluster well in vector space, and pure keyword search misses paraphrases. So every query runs through both, in parallel:

- **Dense retrieval** (`src/lib/rag/retrieve-dense.js`) — the query is embedded with the same `Xenova/all-MiniLM-L6-v2` model used to embed article chunks, then matched by cosine distance (`<=>`) against `article_chunks.embedding`, a `pgvector` column indexed with HNSW for approximate nearest-neighbor search.
- **Sparse retrieval** (`src/lib/rag/retrieve-sparse.js`) — plain Postgres full-text search (`to_tsvector`/`plainto_tsquery`/`ts_rank`) over the same chunks, catching exact-term matches dense search can blur.
- **Fusion** (`src/lib/rag/fuse.js`) — the two ranked lists (on incomparable scales: cosine distance vs. `ts_rank`) are merged by **Reciprocal Rank Fusion**: each chunk's score is `Σ 1/(k + rank)` summed over whichever list(s) it appears in, so a chunk both methods rank highly wins regardless of either method's raw score.
- **Reranking** (`src/lib/rag/rerank.js`) — the top ~25 fused candidates are rescored by a cross-encoder (`Xenova/ms-marco-MiniLM-L-6-v2`), which jointly encodes `(query, chunk)` pairs for a much more accurate — but far more expensive — relevance signal than embedding similarity alone. Only the reranked top 5–8 chunks go to the model.

### Generation: grounded, cited, and allowed to say "I don't know"

The final chunks are handed to a strict LangChain prompt (`src/lib/rag/generate.js`) with three rules: answer only from the given chunks, cite the source `article_id` inline on every claim, and respond with a fixed "not enough recent coverage" message instead of guessing when the retrieved evidence is weak. This is what keeps answers tied to what SwiftIQ actually scraped, rather than the model's general knowledge.

`src/lib/rag/answer.js` wires the full pipeline (retrieve → fuse → rerank → generate) into one callable function, exposed at `POST /api/rag/query`. The same pipeline also exists as a LangGraph `StateGraph` (`src/lib/rag/graph.js`) — currently a linear graph producing identical answers to the plain function, but structured so each stage is an independently addressable node. That's the foundation for the agentic behavior being built next: a `grade` node that checks whether retrieved evidence is actually strong enough, looping back to rewrite the query and retrieve again if not (Corrective RAG), and a `critique` node that self-checks the generated answer's groundedness before returning it — instead of a single retrieve-once, answer-once pass.

### Chat model: which LLM actually answers

Every LLM call in the project — classification, summarization, and RAG generation alike — goes through the same rotation (`src/lib/services/llm-router.js`), not a single hardcoded provider:

1. **Gemini** (`gemini-3.5-flash`) is always tried first, via LangChain's `.withStructuredOutput()` for classification/summarization and a plain chat call for generation.
2. If that specific call fails with a quota/429 error — and only then, not on arbitrary errors — it retries once with **Groq** (`openai/gpt-oss-120b`), using the exact same prompt and schema, so the two providers are answering an identical question.
3. For classification/summarization, if both LLM providers are unavailable, the pipeline falls back once more to a deterministic offline method (keyword-matching for classification, extractive sentence-selection for summarization), so ingestion never fully stalls on an outage.

There's no sticky "currently active provider" state — Gemini is retried fresh on every call, since its quota resets daily and it's the stronger model when available.

### What's conversational vs. what's planned

Today, `/api/rag/query` is single-turn: one question in, one cited answer out, no memory between requests. The in-progress roadmap (tracked in `workflow/RAG_4WEEK_TRANSITION_PLAN.md`) adds the agentic grade/critique loop described above, a Postgres-backed LangGraph checkpointer so multi-turn conversations persist across requests, a streaming endpoint (`POST /api/rag/stream`, via the Vercel AI SDK), and a `/dashboard/ask` chat UI — the actual "ask SwiftIQ" conversational experience this retrieval/generation stack is built to support.

## Tech stack

- **Framework**: Next.js 14 (App Router), React
- **Database**: Postgres (Supabase) with the `pgvector` extension, via Prisma (raw SQL for anything involving the `vector` column type, since Prisma doesn't support it natively)
- **LLMs**: Google Gemini (primary), Groq (fallback) — both via LangChain structured output
- **Embeddings / reranking**: `@xenova/transformers` (in-process HuggingFace models, no Python/external API)
- **Orchestration**: LangChain (chains, structured output), LangGraph (stateful/agentic graphs)
- **Email**: Resend
- **Job scheduling**: QStash / Upstash Redis, plus a local cron scheduler for development

## Getting started

```bash
npm install --legacy-peer-deps
cp .env.example .env   # fill in your own keys
npx prisma generate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables

See `.env.example` for the full list. At minimum you'll need:

- `DATABASE_URL` — Postgres connection string (with `pgvector` enabled)
- `GEMINI_API_KEY` — primary LLM
- `GROQ_API_KEY` — fallback LLM (used automatically when Gemini's quota is exhausted)
- `RESEND_API_KEY` — for sending digest emails
- `CRON_SECRET` — bearer token required by `/api/cron/*` routes

### Running the pipeline locally

```bash
npm run cron                       # local cron scheduler, runs all agents on a loop
npx tsx --tsconfig jsconfig.json scripts/test-agents.js all   # one-off run of the full pipeline
```

Individual agents can be run via `scripts/test-agents.js <mode>` (`scrape`, `classify`, `summarize`, `chunk`, `embed`, or `all`).

### Testing the RAG endpoint

```bash
curl -X POST http://localhost:3000/api/rag/query \
  -H "Content-Type: application/json" \
  -d '{"query": "What happened with the missile crater found in Poland?"}'
```

## Project structure

```
src/
  app/
    api/           # Next.js API routes (cron jobs, dashboard, subscriptions, RAG query)
    dashboard/      # user-facing dashboard UI
  lib/
    agents/         # scraper, classifier, summarizer, chunker, embedder
    rag/            # dense/sparse retrieval, RRF fusion, reranking, generation, LangGraph pipeline
    services/       # Gemini/Groq LangChain services, LLM router, DB client
prisma/
  schema.prisma     # Article, ArticleChunk (pgvector), ArticleSummary, Subscription, etc.
workflow/
  RAG_4WEEK_TRANSITION_PLAN.md   # the staged plan this RAG layer was built against
scripts/
  day*.js           # day-by-day build/verification scripts from the RAG transition plan
```

## Deployment

Deploys like any Next.js app — e.g. on [Vercel](https://vercel.com/new). Make sure the production Postgres database has the `pgvector` extension enabled and an HNSW index on `article_chunks.embedding` before relying on retrieval at scale.
