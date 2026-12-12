import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkRepository } from '../scripts/check-repository.mjs';

const exec = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ execFileSync: exec }));

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const url = 'https://github.com/lgch3136/xuanshu.git';
const tip = 'a'.repeat(40);

// No working-tree changes or network access, including the simulated remote check.
function mockRepo(options: {
  fetch?: string; push?: string; root?: string; tracked?: string; history?: string;
  metadata?: object; remoteTip?: string; offline?: boolean; branch?: string;
} = {}) {
  exec.mockImplementation((cmd: string, args: string[]) => {
    if (cmd === 'gh') {
      if (options.offline) throw Error('private upstream error');
      expect(args.slice(0, 3)).toEqual(['api', '--hostname', 'github.com']);
      if (args[3] === 'repos/lgch3136/xuanshu') return JSON.stringify({
        id: 1240736092, full_name: 'lgch3136/xuanshu', default_branch: 'main',
        archived: false, private: false, permissions: { push: true }, ...options.metadata,
      });
      expect(args[3]).toBe('repos/lgch3136/xuanshu/git/ref/heads/main');
      return JSON.stringify({ ref: 'refs/heads/main', object: { type: 'commit', sha: options.remoteTip ?? tip } });
    }
    expect(cmd).toBe('git');
    switch (args[0]) {
      case 'remote': return (args.includes('--push') ? options.push : options.fetch) ?? url;
      case 'branch': return options.branch ?? 'main';
      case 'merge-base': return '';
      case 'ls-files': return options.tracked ?? '.env.example\0README.md\0';
      case 'log': return options.history ?? '';
      case 'rev-parse':
        if (args[1] === '--show-toplevel') return options.root ?? root;
        if (args[1] === '--abbrev-ref') return 'origin/main';
        return args[1] === '--short' ? 'bbbbbbb' : tip;
      default: throw Error('Unexpected Git call');
    }
  });
}

afterEach(() => exec.mockReset());

describe('玄枢发布目标', () => {
  it('离线检查不联网；SSH 地址和 HTTPS 地址可混用', () => {
    mockRepo({ push: 'git@github.com:lgch3136/xuanshu.git' });
    expect(checkRepository()).toContain('lgch3136/xuanshu');
    expect(exec.mock.calls.some(args => args[0] === 'gh')).toBe(false);
  });
  it('只读核对仓库 ID 和最新主分支', () => {
    mockRepo();
    expect(checkRepository(true)).toContain('main → origin/main');
    expect(exec.mock.calls.filter(args => args[0] === 'gh')).toHaveLength(2);
  });
  it.each([
    { root: '/different-root' }, { branch: 'old-sync' },
    { fetch: 'https://github.com/example/xuanshu.git' }, { push: url + '\n' + url },
    { tracked: 'README.md\0.env.local\0' }, { history: 'docs/engineering-maintenance-old.md\0' },
  ])('在联网前阻止本机目标或范围错误 %j', options => {
    mockRepo(options);
    expect(() => checkRepository(true)).toThrow();
    expect(exec.mock.calls.some(args => args[0] === 'gh')).toBe(false);
  });
  it.each([
    { metadata: { id: 1 } }, { metadata: { full_name: 'example/xuanshu' } },
    { metadata: { private: true } }, { metadata: { archived: true } },
    { metadata: { default_branch: 'old-sync' } }, { metadata: { permissions: { push: false } } },
    { remoteTip: 'c'.repeat(40) },
  ])('拒绝归属、权限、目标或基线变化 %j', options => {
    mockRepo(options);
    expect(() => checkRepository(true)).toThrow(/仓库编号|推送权限|origin\/main/);
  });
  it('在线检查失败时不降级成离线通过，也不回显底层错误', () => {
    mockRepo({ offline: true });
    expect(() => checkRepository(true)).toThrow(/^无法核对 GitHub/);
  });
});
