import Link from 'next/link';
import {
  assignReadyTasks,
  createCollaborationSession,
  getAgentProfiles,
  getSessionTemplates,
} from '@/lib/agents/collaboration';

const DEMO_NOW = '2026-06-12T08:00:00.000Z';

export default function AgentPreviewPage() {
  const agents = getAgentProfiles();
  const templates = getSessionTemplates();
  const sessions = templates.map(template => assignReadyTasks(
    createCollaborationSession(template.id, {
      sessionId: `xuan-shu-${template.id}`,
      now: DEMO_NOW,
    }),
    DEMO_NOW,
  ));

  return (
    <main className="agents-shell">
      <header className="agents-topbar">
        <Link href="/preview" className="chart-back">‹ 预览</Link>
        <span>多 Agent 协同</span>
        <nav aria-label="协同导航">
          <Link href="/">首页</Link>
          <Link href="/chart">起盘</Link>
          <Link href="/heming">合盘</Link>
        </nav>
      </header>

      <section className="agents-command">
        <div>
          <span>AGENT · SESSION · BOARD</span>
          <h1>玄枢协同会话</h1>
        </div>
        <div className="agents-metrics" aria-label="协同概览">
          <strong>{sessions.length}</strong>
          <span>默认会话</span>
          <strong>{agents.length}</strong>
          <span>角色</span>
        </div>
      </section>

      <section className="agents-session-grid" aria-label="默认协同会话">
        {sessions.map(session => {
          const activeTasks = session.tasks.filter(task => task.status === 'running');
          return (
            <article key={session.id} className="agents-session-card">
              <div className="agents-card-head">
                <span>{session.templateId}</span>
                <strong>{session.name}</strong>
              </div>
              <p>{session.goal}</p>
              <div className="agents-chip-row">
                {session.agentIds.map(agentId => (
                  <span key={agentId}>{agents.find(agent => agent.id === agentId)?.name ?? agentId}</span>
                ))}
              </div>
              <div className="agents-task-list">
                {session.tasks.map(task => (
                  <div key={task.id} className="agents-task-row" data-status={task.status}>
                    <span>{task.status}</span>
                    <strong>{task.title}</strong>
                    <em>{agents.find(agent => agent.id === task.ownerAgentId)?.name ?? task.ownerAgentId}</em>
                  </div>
                ))}
              </div>
              <div className="agents-card-foot">
                <span>{session.sharedMemoryIds.length} 组共享记忆</span>
                <span>{activeTasks.length ? activeTasks.map(task => task.title).join(' / ') : '等待分配'}</span>
              </div>
            </article>
          );
        })}
      </section>

      <section className="agents-roster" aria-label="角色编队">
        <div className="agents-section-title">
          <span>ROSTER</span>
          <h2>角色编队</h2>
        </div>
        <div className="agents-roster-grid">
          {agents.map(agent => (
            <article key={agent.id}>
              <span>{agent.role}</span>
              <h3>{agent.name}</h3>
              <p>{agent.description}</p>
              <div>
                {agent.owns.map(item => <small key={item}>{item}</small>)}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="agents-log-panel" aria-label="事件日志">
        <div className="agents-section-title">
          <span>EVENT LOG</span>
          <h2>单盘会话事件</h2>
        </div>
        <div className="agents-log-list">
          {sessions[0]?.events.slice(0, 7).map(event => (
            <div key={event.id}>
              <time>{event.createdAt.slice(11, 16)}</time>
              <span>{event.type}</span>
              <p>{event.message}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
