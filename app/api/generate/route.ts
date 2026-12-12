import { NextResponse } from 'next/server';
import { generateChart } from '@/lib/ziwei/algorithm';
import { readBoundedJson } from '@/lib/ai/request-guard';
import { parseZiweiBirthInfo } from '@/lib/ziwei/request';

export async function POST(req: Request) {
  try {
    const body = await readBoundedJson(req, 16_000);
    if (!body.ok) return body.error;
    const parsed = parseZiweiBirthInfo(body.value);
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    return NextResponse.json(generateChart(parsed.birthInfo));
  } catch {
    return NextResponse.json({ error: '命盘生成失败，请核对出生信息后重试。' }, { status: 500 });
  }
}
