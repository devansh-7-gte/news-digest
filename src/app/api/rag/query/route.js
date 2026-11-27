import { NextResponse } from 'next/server';
import { answerQuery } from '@/lib/rag/answer';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    const query = body?.query;

    if (!query || typeof query !== 'string' || !query.trim()) {
      return NextResponse.json({ error: 'Missing or invalid "query" field' }, { status: 400 });
    }

    const { answer, sources } = await answerQuery(query.trim());

    return NextResponse.json({ answer, sources });
  } catch (error) {
    console.error('[RAG] /api/rag/query failed:', error.message);
    return NextResponse.json(
      { error: 'Query execution failed', message: error.message },
      { status: 500 }
    );
  }
}
