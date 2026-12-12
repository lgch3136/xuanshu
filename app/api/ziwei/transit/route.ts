import { NextResponse } from 'next/server';
import { readBoundedJson } from '@/lib/ai/request-guard';
import { parseZiweiBirthInfo } from '@/lib/ziwei/request';
import { generateZiweiTransitLayer } from '@/lib/ziwei/transit';
import type { ZiweiTransitRequest } from '@/lib/ziwei/transit';
import { isValidZiweiTargetMoment } from '@/lib/ziwei/time-navigation';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseTransitRequest(value: Record<string, unknown>): ZiweiTransitRequest | null {
  if (value.scope === 'daxian') {
    if (!Number.isInteger(value.startAge) || !Number.isInteger(value.endAge)) return null;
    return {
      scope: 'daxian',
      startAge: value.startAge as number,
      endAge: value.endAge as number,
    };
  }

  if (value.scope === 'liunian') {
    if (!Number.isInteger(value.targetYear)) return null;
    const fineParts = [value.targetMonth, value.targetDay, value.targetHour, value.targetMinute];
    if (fineParts.every(part => part === undefined)) {
      return { scope: 'liunian', targetYear: value.targetYear as number };
    }
    if (!fineParts.every(Number.isInteger)) return null;
    const moment = {
      year: value.targetYear as number,
      month: value.targetMonth as number,
      day: value.targetDay as number,
      hour: value.targetHour as number,
      minute: value.targetMinute as number,
    };
    if (!isValidZiweiTargetMoment(moment)) return null;
    return {
      scope: 'liunian',
      targetYear: moment.year,
      targetMonth: moment.month,
      targetDay: moment.day,
      targetHour: moment.hour,
      targetMinute: moment.minute,
    };
  }

  if (value.scope === 'liuyue' || value.scope === 'liuri' || value.scope === 'liushi') {
    const target = {
      year: value.targetYear,
      month: value.targetMonth,
      day: value.targetDay,
      hour: value.targetHour,
      minute: value.targetMinute,
    };
    if (!Object.values(target).every(Number.isInteger)) return null;
    const moment = target as { year: number; month: number; day: number; hour: number; minute: number };
    if (!isValidZiweiTargetMoment(moment)) return null;
    return { scope: value.scope, ...moment };
  }

  return null;
}

export async function POST(req: Request) {
  try {
    const decoded = await readBoundedJson(req, 16_000);
    if (!decoded.ok) return decoded.error;

    const parsedBirthInfo = parseZiweiBirthInfo(decoded.value);
    if ('error' in parsedBirthInfo) {
      return NextResponse.json({ error: parsedBirthInfo.error }, { status: 400 });
    }
    if (!isRecord(decoded.value)) {
      return NextResponse.json({ error: '限运请求不完整' }, { status: 400 });
    }

    const transitRequest = parseTransitRequest(decoded.value);
    if (!transitRequest) {
      return NextResponse.json({ error: '限运请求不完整' }, { status: 400 });
    }

    const layer = generateZiweiTransitLayer(parsedBirthInfo.birthInfo, transitRequest);
    return NextResponse.json(layer);
  } catch (error) {
    const message = error instanceof Error ? error.message : '紫微限运排盘失败';
    if (error instanceof RangeError) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
