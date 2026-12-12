import { NextResponse } from 'next/server';
import { readBoundedJson } from '@/lib/ai/request-guard';
import { generateBaziChart } from '@/lib/bazi/algorithm';
import { parseBaziBirthInfo } from '@/lib/bazi/request';
import { findSimilarBaziReferences } from '@/lib/references/bazi-similarity';

export async function POST(req: Request) {
  try {
    const decoded = await readBoundedJson(req, 16_000);
    if (!decoded.ok) return decoded.error;
    const parsed = parseBaziBirthInfo(decoded.value);
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const chart = generateBaziChart(parsed.birthInfo);
    // Similarity only depends on the natal chart. Time changes keep the existing results.
    if (new URL(req.url).searchParams.get('cases') === 'skip') return NextResponse.json(chart);
    return NextResponse.json({
      ...chart,
      similarCases: findSimilarBaziReferences(chart),
    });
  } catch {
    return NextResponse.json({ error: '暂时无法排盘，请稍后重试。' }, { status: 500 });
  }
}
