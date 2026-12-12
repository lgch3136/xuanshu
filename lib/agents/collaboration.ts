export type AgentId =
  | 'coordinator'
  | 'chart-analyst'
  | 'classic-researcher'
  | 'pattern-analyst'
  | 'heming-analyst'
  | 'content-curator'
  | 'engineer'
  | 'safety-reviewer'
  | 'narrator';

export type SessionTemplateId =
  | 'chart-reading'
  | 'heming-reading'
  | 'knowledge-curation'
  | 'engineering-maintenance';

export type SessionStatus = 'active' | 'blocked' | 'done';
export type TaskStatus = 'queued' | 'running' | 'blocked' | 'review' | 'done';

export interface AgentProfile {
  id: AgentId;
  name: string;
  role: string;
  description: string;
  owns: string[];
  handoff: string[];
}

export interface TaskArtifact {
  id: string;
  taskId: string;
  agentId: AgentId;
  title: string;
  summary: string;
  path?: string;
  createdAt: string;
}

export interface CollaborationTask {
  id: string;
  title: string;
  ownerAgentId: AgentId;
  status: TaskStatus;
  dependsOn: string[];
  acceptanceCriteria: string[];
  contextKeys: string[];
  artifacts: TaskArtifact[];
  resultSummary?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface CollaborationEvent {
  id: string;
  type:
    | 'session_created'
    | 'task_created'
    | 'task_assigned'
    | 'artifact_recorded'
    | 'task_completed'
    | 'session_completed';
  sessionId: string;
  taskId?: string;
  actorId: AgentId;
  message: string;
  createdAt: string;
}

export interface CollaborationSession {
  id: string;
  templateId: SessionTemplateId;
  name: string;
  goal: string;
  status: SessionStatus;
  summary: string;
  sharedMemoryIds: string[];
  agentIds: AgentId[];
  tasks: CollaborationTask[];
  events: CollaborationEvent[];
  createdAt: string;
  updatedAt: string;
}

interface TaskTemplate {
  id: string;
  title: string;
  ownerAgentId: AgentId;
  dependsOn?: string[];
  acceptanceCriteria: string[];
  contextKeys?: string[];
}

export interface SessionTemplate {
  id: SessionTemplateId;
  name: string;
  goal: string;
  summary: string;
  sharedMemoryIds: string[];
  agentIds: AgentId[];
  tasks: TaskTemplate[];
}

interface CreateSessionOptions {
  sessionId?: string;
  goal?: string;
  now?: string;
}

interface RecordArtifactInput {
  taskId: string;
  agentId: AgentId;
  title: string;
  summary: string;
  path?: string;
  now?: string;
}

interface CompleteTaskInput {
  actorId: AgentId;
  summary: string;
  now?: string;
}

const DEFAULT_NOW = '2026-06-12T00:00:00.000Z';

const AGENT_PROFILES: AgentProfile[] = [
  {
    id: 'coordinator',
    name: '总控协调员',
    role: 'Orchestrator',
    description: '拆分任务、维护共享记忆、控制依赖顺序，并把各 agent 的产物合并成可交付结果。',
    owns: ['任务图', '事件日志', '最终汇总', '阻塞升级'],
    handoff: ['当前目标', '已完成任务', '待确认问题', '下一步建议'],
  },
  {
    id: 'chart-analyst',
    name: '命盘结构师',
    role: 'Chart Analyst',
    description: '读取命盘十二宫、主星、辅星、四化、大限流年，输出结构化读盘依据。',
    owns: ['命盘摘要', '宫位扫描', '三方四正关系'],
    handoff: ['关键宫位', '星曜组合', '四化触发点', '不确定项'],
  },
  {
    id: 'classic-researcher',
    name: '古籍检索员',
    role: 'Classic Researcher',
    description: '从项目古籍和知识库中寻找可复核依据，避免解读变成空泛模板。',
    owns: ['古籍证据', '知识库引用', '术语校验'],
    handoff: ['引用来源', '对应宫位或星曜', '可用解释', '禁用误读'],
  },
  {
    id: 'pattern-analyst',
    name: '格局合成师',
    role: 'Pattern Synthesizer',
    description: '汇总格局命中、相互增强或冲突的结构，形成主题判断。',
    owns: ['格局判断', '强弱关系', '主题归纳'],
    handoff: ['命中格局', '冲突格局', '优先级', '解释边界'],
  },
  {
    id: 'heming-analyst',
    name: '合盘参照师',
    role: 'Relationship Analyst',
    description: '对双盘命宫、夫妻宫、福德宫、迁移宫、财帛宫做关系合参。',
    owns: ['双盘差异', '互补点', '冲突点', '相处规则'],
    handoff: ['双方画像', '关系张力', '协作建议', '风险提醒'],
  },
  {
    id: 'content-curator',
    name: '知识编校员',
    role: 'Knowledge Curator',
    description: '维护古籍、星曜知识页和 SEO 知识图谱的内容一致性。',
    owns: ['内容结构', '术语一致性', '内部链接'],
    handoff: ['新增条目', '修订条目', '链接建议', '待复核来源'],
  },
  {
    id: 'engineer',
    name: '工程执行员',
    role: 'Engineer',
    description: '在明确边界内实现代码、接口、页面和测试，保证现有功能不被打散。',
    owns: ['代码变更', '测试补充', '构建验证'],
    handoff: ['修改文件', '验证结果', '残余风险', '回滚提示'],
  },
  {
    id: 'safety-reviewer',
    name: '安全审校员',
    role: 'Safety Reviewer',
    description: '检查输出是否越过医疗、法律、投资等确定性建议边界，并给出温和替代表达。',
    owns: ['边界审查', '措辞降风险', '用户提醒'],
    handoff: ['风险句子', '替代表达', '必须保留的免责声明'],
  },
  {
    id: 'narrator',
    name: '成稿叙述员',
    role: 'Narrator',
    description: '把多 agent 的结构化产物整理成项目当前语气下的最终用户回答。',
    owns: ['最终成稿', '段落结构', '行动提醒'],
    handoff: ['标题结构', '引用依据', '结论层级', '下一步问题'],
  },
];

const SESSION_TEMPLATES: SessionTemplate[] = [
  {
    id: 'chart-reading',
    name: '单盘多视角解读会话',
    goal: '为一张紫微命盘生成可复核、可追溯、不过度断言的多 agent 解读。',
    summary: '总控先压缩命盘上下文，再由命盘、古籍、格局、安全和成稿 agent 逐步协同。',
    sharedMemoryIds: ['chart-json', 'local-reading', 'classics-index', 'pattern-hits', 'safety-boundary'],
    agentIds: ['coordinator', 'chart-analyst', 'classic-researcher', 'pattern-analyst', 'safety-reviewer', 'narrator'],
    tasks: [
      {
        id: 'chart-context',
        title: '压缩命盘上下文',
        ownerAgentId: 'coordinator',
        acceptanceCriteria: ['出生信息、十二宫、四化、大限流年被整理成可共享摘要。'],
        contextKeys: ['chart-json'],
      },
      {
        id: 'palace-scan',
        title: '扫描宫位与星曜结构',
        ownerAgentId: 'chart-analyst',
        dependsOn: ['chart-context'],
        acceptanceCriteria: ['指出命宫、身宫、三方四正、重点宫位和星曜组合。'],
        contextKeys: ['chart-json', 'chart-context'],
      },
      {
        id: 'classic-evidence',
        title: '抽取古籍与知识库依据',
        ownerAgentId: 'classic-researcher',
        dependsOn: ['palace-scan'],
        acceptanceCriteria: ['每条依据都能对应到宫位、星曜、格局或四化。'],
        contextKeys: ['classics-index', 'local-reading'],
      },
      {
        id: 'pattern-synthesis',
        title: '合成格局与主题判断',
        ownerAgentId: 'pattern-analyst',
        dependsOn: ['palace-scan', 'classic-evidence'],
        acceptanceCriteria: ['区分强信号、弱信号和互相抵消的判断。'],
        contextKeys: ['pattern-hits', 'classic-evidence'],
      },
      {
        id: 'safety-review',
        title: '审校风险边界',
        ownerAgentId: 'safety-reviewer',
        dependsOn: ['pattern-synthesis'],
        acceptanceCriteria: ['移除确定性医疗、法律、投资和恐吓式表达。'],
        contextKeys: ['safety-boundary', 'pattern-synthesis'],
      },
      {
        id: 'final-reading',
        title: '生成最终命盘解读',
        ownerAgentId: 'narrator',
        dependsOn: ['safety-review'],
        acceptanceCriteria: ['输出按主题分段，并保留可复核依据和温和提醒。'],
        contextKeys: ['palace-scan', 'classic-evidence', 'pattern-synthesis', 'safety-review'],
      },
    ],
  },
  {
    id: 'heming-reading',
    name: '双盘合参协同会话',
    goal: '围绕两张命盘生成关系差异、互补、冲突和相处规则。',
    summary: '合盘参照师主导双盘结构，总控协调古籍证据、安全审校与最终成稿。',
    sharedMemoryIds: ['chart-a-json', 'chart-b-json', 'heming-knowledge', 'relationship-boundary'],
    agentIds: ['coordinator', 'heming-analyst', 'classic-researcher', 'safety-reviewer', 'narrator'],
    tasks: [
      {
        id: 'dual-context',
        title: '整理双盘上下文',
        ownerAgentId: 'coordinator',
        acceptanceCriteria: ['双方命宫、夫妻宫、福德宫、迁移宫和财帛宫摘要完整。'],
        contextKeys: ['chart-a-json', 'chart-b-json'],
      },
      {
        id: 'relationship-scan',
        title: '分析互补与冲突',
        ownerAgentId: 'heming-analyst',
        dependsOn: ['dual-context'],
        acceptanceCriteria: ['列出双方差异、互补点、冲突点和相处规则。'],
        contextKeys: ['dual-context', 'heming-knowledge'],
      },
      {
        id: 'relationship-evidence',
        title: '校验合盘依据',
        ownerAgentId: 'classic-researcher',
        dependsOn: ['relationship-scan'],
        acceptanceCriteria: ['依据不脱离双方命盘结构，不使用空泛关系话术。'],
        contextKeys: ['relationship-scan', 'heming-knowledge'],
      },
      {
        id: 'relationship-safety',
        title: '审校关系建议边界',
        ownerAgentId: 'safety-reviewer',
        dependsOn: ['relationship-evidence'],
        acceptanceCriteria: ['避免操控、恐吓、宿命化和替用户做重大决定。'],
        contextKeys: ['relationship-boundary'],
      },
      {
        id: 'relationship-reading',
        title: '生成合盘成稿',
        ownerAgentId: 'narrator',
        dependsOn: ['relationship-safety'],
        acceptanceCriteria: ['输出包含缘分结构、相处建议、风险提醒和后续提问方向。'],
        contextKeys: ['relationship-scan', 'relationship-evidence', 'relationship-safety'],
      },
    ],
  },
  {
    id: 'knowledge-curation',
    name: '古籍知识编校会话',
    goal: '维护古籍原文、星曜知识页和 SEO 知识图谱之间的一致性。',
    summary: '知识编校员整理内容，古籍检索员复核依据，工程执行员负责落地，安全审校员把关表达。',
    sharedMemoryIds: ['classics-data', 'seo-knowledge', 'star-topics', 'content-style'],
    agentIds: ['coordinator', 'content-curator', 'classic-researcher', 'engineer', 'safety-reviewer'],
    tasks: [
      {
        id: 'content-scope',
        title: '确定编校范围',
        ownerAgentId: 'coordinator',
        acceptanceCriteria: ['明确本轮处理的星曜、宫位、古籍章节和验收标准。'],
        contextKeys: ['star-topics', 'seo-knowledge'],
      },
      {
        id: 'source-review',
        title: '复核原文与术语',
        ownerAgentId: 'classic-researcher',
        dependsOn: ['content-scope'],
        acceptanceCriteria: ['引用、术语和解释口径与项目古籍数据一致。'],
        contextKeys: ['classics-data'],
      },
      {
        id: 'content-update-plan',
        title: '形成内容更新方案',
        ownerAgentId: 'content-curator',
        dependsOn: ['source-review'],
        acceptanceCriteria: ['给出新增、修改、合并和内部链接调整清单。'],
        contextKeys: ['source-review', 'content-style'],
      },
      {
        id: 'content-implementation',
        title: '落地内容与链接改动',
        ownerAgentId: 'engineer',
        dependsOn: ['content-update-plan'],
        acceptanceCriteria: ['代码和数据改动范围清晰，可通过类型检查。'],
        contextKeys: ['content-update-plan'],
      },
      {
        id: 'content-safety',
        title: '审校内容边界',
        ownerAgentId: 'safety-reviewer',
        dependsOn: ['content-implementation'],
        acceptanceCriteria: ['内容不构成医疗、法律、投资或重大人生决策建议。'],
        contextKeys: ['content-implementation'],
      },
    ],
  },
  {
    id: 'engineering-maintenance',
    name: '工程维护协同会话',
    goal: '用多 agent 流程处理功能开发、缺陷修复、测试和发布前审查。',
    summary: '总控拆任务，工程执行员实现，安全审校员检查风险，最后由总控汇总验证结果。',
    sharedMemoryIds: ['repo-map', 'implementation-plan', 'test-results', 'release-notes'],
    agentIds: ['coordinator', 'engineer', 'safety-reviewer'],
    tasks: [
      {
        id: 'scope-map',
        title: '梳理改动范围',
        ownerAgentId: 'coordinator',
        acceptanceCriteria: ['列出触碰文件、依赖风险和验收命令。'],
        contextKeys: ['repo-map'],
      },
      {
        id: 'implementation',
        title: '实现代码改动',
        ownerAgentId: 'engineer',
        dependsOn: ['scope-map'],
        acceptanceCriteria: ['改动遵循现有架构，不回退他人修改。'],
        contextKeys: ['implementation-plan'],
      },
      {
        id: 'verification',
        title: '运行验证并修复问题',
        ownerAgentId: 'engineer',
        dependsOn: ['implementation'],
        acceptanceCriteria: ['测试、类型检查或构建结果被记录。'],
        contextKeys: ['test-results'],
      },
      {
        id: 'final-review',
        title: '发布前审查',
        ownerAgentId: 'safety-reviewer',
        dependsOn: ['verification'],
        acceptanceCriteria: ['风险、残余问题和用户可见变化被明确说明。'],
        contextKeys: ['release-notes'],
      },
    ],
  },
];

function makeEvent(
  sessionId: string,
  index: number,
  input: Omit<CollaborationEvent, 'id' | 'sessionId'>,
): CollaborationEvent {
  return {
    ...input,
    id: `${sessionId}:event-${String(index).padStart(3, '0')}`,
    sessionId,
  };
}

function nextEvent(
  session: CollaborationSession,
  input: Omit<CollaborationEvent, 'id' | 'sessionId'>,
): CollaborationEvent {
  return makeEvent(session.id, session.events.length + 1, input);
}

function cloneTasks(tasks: TaskTemplate[]): CollaborationTask[] {
  return tasks.map(task => ({
    id: task.id,
    title: task.title,
    ownerAgentId: task.ownerAgentId,
    status: 'queued',
    dependsOn: task.dependsOn ?? [],
    acceptanceCriteria: [...task.acceptanceCriteria],
    contextKeys: task.contextKeys ? [...task.contextKeys] : [],
    artifacts: [],
  }));
}

function requireTask(session: CollaborationSession, taskId: string): CollaborationTask {
  const task = session.tasks.find(item => item.id === taskId);
  if (!task) throw new Error(`Unknown collaboration task: ${taskId}`);
  return task;
}

function isTaskReady(task: CollaborationTask, completedTaskIds: Set<string>): boolean {
  return task.status === 'queued' && task.dependsOn.every(id => completedTaskIds.has(id));
}

export function getAgentProfiles(): AgentProfile[] {
  return AGENT_PROFILES.map(profile => ({
    ...profile,
    owns: [...profile.owns],
    handoff: [...profile.handoff],
  }));
}

export function getSessionTemplates(): SessionTemplate[] {
  return SESSION_TEMPLATES.map(template => ({
    ...template,
    sharedMemoryIds: [...template.sharedMemoryIds],
    agentIds: [...template.agentIds],
    tasks: template.tasks.map(task => ({
      ...task,
      dependsOn: task.dependsOn ? [...task.dependsOn] : undefined,
      acceptanceCriteria: [...task.acceptanceCriteria],
      contextKeys: task.contextKeys ? [...task.contextKeys] : undefined,
    })),
  }));
}

export function createCollaborationSession(
  templateId: SessionTemplateId,
  options: CreateSessionOptions = {},
): CollaborationSession {
  const template = SESSION_TEMPLATES.find(item => item.id === templateId);
  if (!template) throw new Error(`Unknown collaboration session template: ${templateId}`);

  const now = options.now ?? DEFAULT_NOW;
  const sessionId = options.sessionId ?? `${templateId}-${now.replace(/[^0-9]/g, '').slice(0, 14)}`;
  const tasks = cloneTasks(template.tasks);
  const events = [
    makeEvent(sessionId, 1, {
      type: 'session_created',
      actorId: 'coordinator',
      message: `创建“${template.name}”。`,
      createdAt: now,
    }),
    ...tasks.map((task, index) => makeEvent(sessionId, index + 2, {
      type: 'task_created' as const,
      taskId: task.id,
      actorId: 'coordinator' as const,
      message: `登记任务：${task.title}。`,
      createdAt: now,
    })),
  ];

  return {
    id: sessionId,
    templateId,
    name: template.name,
    goal: options.goal ?? template.goal,
    status: 'active',
    summary: template.summary,
    sharedMemoryIds: [...template.sharedMemoryIds],
    agentIds: [...template.agentIds],
    tasks,
    events,
    createdAt: now,
    updatedAt: now,
  };
}

export function getReadyTasks(session: CollaborationSession): CollaborationTask[] {
  const completedTaskIds = new Set(
    session.tasks.filter(task => task.status === 'done').map(task => task.id),
  );
  return session.tasks.filter(task => isTaskReady(task, completedTaskIds));
}

export function assignReadyTasks(session: CollaborationSession, now = DEFAULT_NOW): CollaborationSession {
  const readyTaskIds = new Set(getReadyTasks(session).map(task => task.id));
  if (readyTaskIds.size === 0) return session;

  const updated: CollaborationSession = {
    ...session,
    tasks: session.tasks.map(task => readyTaskIds.has(task.id)
      ? { ...task, status: 'running', startedAt: now }
      : task),
    events: [...session.events],
    updatedAt: now,
  };

  for (const task of session.tasks) {
    if (!readyTaskIds.has(task.id)) continue;
    updated.events.push(nextEvent(updated, {
      type: 'task_assigned',
      taskId: task.id,
      actorId: 'coordinator',
      message: `分配任务“${task.title}”给 ${task.ownerAgentId}。`,
      createdAt: now,
    }));
  }

  return updated;
}

export function recordTaskArtifact(
  session: CollaborationSession,
  input: RecordArtifactInput,
): CollaborationSession {
  const task = requireTask(session, input.taskId);
  const now = input.now ?? DEFAULT_NOW;
  const artifact: TaskArtifact = {
    id: `${session.id}:${task.id}:artifact-${task.artifacts.length + 1}`,
    taskId: task.id,
    agentId: input.agentId,
    title: input.title,
    summary: input.summary,
    path: input.path,
    createdAt: now,
  };

  const updated: CollaborationSession = {
    ...session,
    tasks: session.tasks.map(item => item.id === task.id
      ? { ...item, artifacts: [...item.artifacts, artifact] }
      : item),
    events: [...session.events],
    updatedAt: now,
  };

  updated.events.push(nextEvent(updated, {
    type: 'artifact_recorded',
    taskId: task.id,
    actorId: input.agentId,
    message: `记录产物“${input.title}”。`,
    createdAt: now,
  }));

  return updated;
}

export function completeTask(
  session: CollaborationSession,
  taskId: string,
  input: CompleteTaskInput,
): CollaborationSession {
  const task = requireTask(session, taskId);
  const now = input.now ?? DEFAULT_NOW;
  if (task.status === 'done') return session;

  const tasks = session.tasks.map(item => item.id === taskId
    ? { ...item, status: 'done' as const, resultSummary: input.summary, completedAt: now }
    : item);
  const isSessionDone = tasks.every(item => item.status === 'done');

  const updated: CollaborationSession = {
    ...session,
    status: isSessionDone ? 'done' : session.status,
    tasks,
    events: [...session.events],
    updatedAt: now,
  };

  updated.events.push(nextEvent(updated, {
    type: 'task_completed',
    taskId,
    actorId: input.actorId,
    message: input.summary,
    createdAt: now,
  }));

  if (isSessionDone) {
    updated.events.push(nextEvent(updated, {
      type: 'session_completed',
      actorId: 'coordinator',
      message: `会话“${session.name}”全部任务完成。`,
      createdAt: now,
    }));
  }

  return updated;
}
