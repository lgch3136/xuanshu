import { describe, expect, it, vi } from 'vitest';
import { GET, POST } from '../app/api/agent-sessions/route';
import {
  assignReadyTasks,
  completeTask,
  createCollaborationSession,
  getReadyTasks,
  recordTaskArtifact,
} from '../lib/agents/collaboration';

describe('agent collaboration sessions', () => {
  it('keeps the developer session demo and API out of production', async () => {
    const request = () => new Request('http://localhost/api/agent-sessions', {
      method: 'POST', body: JSON.stringify({ templateId: 'engineering-maintenance' }),
    });
    try {
      vi.stubEnv('NODE_ENV', 'production');
      expect((await GET()).status).toBe(404);
      expect((await POST(request())).status).toBe(404);
      vi.stubEnv('NODE_ENV', 'development');
      expect((await GET()).status).toBe(200);
      expect((await POST(request())).status).toBe(200);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('creates a chart-reading session with auditable tasks and agents', () => {
    const session = createCollaborationSession('chart-reading', {
      sessionId: 'session-chart-demo',
      goal: '为一张命盘生成多视角解读',
      now: '2026-06-12T08:00:00.000Z',
    });

    expect(session.id).toBe('session-chart-demo');
    expect(session.status).toBe('active');
    expect(session.agentIds).toEqual([
      'coordinator',
      'chart-analyst',
      'classic-researcher',
      'pattern-analyst',
      'safety-reviewer',
      'narrator',
    ]);
    expect(session.tasks.map(task => task.id)).toEqual([
      'chart-context',
      'palace-scan',
      'classic-evidence',
      'pattern-synthesis',
      'safety-review',
      'final-reading',
    ]);
    expect(getReadyTasks(session).map(task => task.id)).toEqual(['chart-context']);
    expect(session.events[0]).toMatchObject({
      type: 'session_created',
      actorId: 'coordinator',
      sessionId: 'session-chart-demo',
    });
  });

  it('assigns tasks only after dependencies are complete', () => {
    let session = createCollaborationSession('chart-reading', {
      sessionId: 'session-flow',
      now: '2026-06-12T08:00:00.000Z',
    });

    session = assignReadyTasks(session, '2026-06-12T08:01:00.000Z');

    expect(session.tasks.find(task => task.id === 'chart-context')?.status).toBe('running');
    expect(session.tasks.find(task => task.id === 'palace-scan')?.status).toBe('queued');
    expect(session.events.at(-1)).toMatchObject({
      type: 'task_assigned',
      taskId: 'chart-context',
      actorId: 'coordinator',
    });

    session = recordTaskArtifact(session, {
      taskId: 'chart-context',
      agentId: 'coordinator',
      title: '命盘上下文摘要',
      summary: '已压缩出生信息、十二宫、四化和当前大限。',
      path: 'memory://chart-context',
      now: '2026-06-12T08:02:00.000Z',
    });
    session = completeTask(session, 'chart-context', {
      actorId: 'coordinator',
      summary: '命盘上下文已整理完毕。',
      now: '2026-06-12T08:03:00.000Z',
    });

    expect(session.tasks.find(task => task.id === 'chart-context')?.artifacts).toHaveLength(1);
    expect(getReadyTasks(session).map(task => task.id)).toEqual(['palace-scan']);
  });

  it('marks the session complete once every task is done', () => {
    let session = createCollaborationSession('engineering-maintenance', {
      sessionId: 'session-engineering',
      now: '2026-06-12T08:00:00.000Z',
    });

    for (let index = 0; index < session.tasks.length; index += 1) {
      session = assignReadyTasks(session, `2026-06-12T08:${index + 1}0:00.000Z`);
      const running = session.tasks.filter(task => task.status === 'running');
      for (const task of running) {
        session = completeTask(session, task.id, {
          actorId: task.ownerAgentId,
          summary: `${task.title} 完成。`,
          now: `2026-06-12T08:${index + 1}5:00.000Z`,
        });
      }
    }

    expect(session.status).toBe('done');
    expect(session.events.at(-1)).toMatchObject({
      type: 'session_completed',
      actorId: 'coordinator',
    });
  });
});
