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
