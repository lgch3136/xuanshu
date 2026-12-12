import { NextResponse } from 'next/server';
import { readBoundedJson } from '@/lib/ai/request-guard';
import {
  assignReadyTasks,
  createCollaborationSession,
  getAgentProfiles,
  getSessionTemplates,
  type SessionTemplateId,
} from '@/lib/agents/collaboration';

function isSessionTemplateId(value: unknown): value is SessionTemplateId {
  return typeof value === 'string' && getSessionTemplates().some(template => template.id === value);
}

export async function GET() {
  if (process.env.NODE_ENV === 'production') return new Response(null, { status: 404 });
  return NextResponse.json({
    agents: getAgentProfiles(),
    templates: getSessionTemplates(),
  });
}

export async function POST(req: Request) {
  if (process.env.NODE_ENV === 'production') return new Response(null, { status: 404 });
  try {
    const decoded = await readBoundedJson(req, 16_000);
    if (!decoded.ok) return decoded.error;
    const body = decoded.value as {
      templateId?: unknown;
      goal?: unknown;
      sessionId?: unknown;
      autoAssign?: unknown;
    };

    if (!body || !isSessionTemplateId(body.templateId)) {
      return NextResponse.json({ error: '未知协同会话模板' }, { status: 400 });
    }

    const now = new Date().toISOString();
    const session = createCollaborationSession(body.templateId, {
      goal: typeof body.goal === 'string' && body.goal.trim() ? body.goal.trim() : undefined,
      sessionId: typeof body.sessionId === 'string' && body.sessionId.trim() ? body.sessionId.trim() : undefined,
      now,
    });

    return NextResponse.json({
      session: body.autoAssign === false ? session : assignReadyTasks(session, now),
    });
  } catch {
    return NextResponse.json({ error: '协同会话创建失败' }, { status: 500 });
  }
}
