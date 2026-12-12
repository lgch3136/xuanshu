import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = 'lgch3136/xuanshu';
const repositoryId = 1240736092;
const cwd = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const expected = new Set(['https://github.com/', 'git@github.com:', 'ssh://git@github.com/']
  .flatMap(prefix => [prefix + project, prefix + project + '.git']));

function github(endpoint) {
  try {
    const text = execFileSync('gh', ['api', '--hostname', 'github.com', 'repos/' + project + endpoint], {
      cwd, encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'],
    });
    return JSON.parse(text);
  } catch {
    throw Error('无法核对 GitHub。请检查网络、GitHub CLI 和登录状态，勿跳过发布核验。');
  }
}

export function checkRepository(remote = false) {
  if (git('rev-parse', '--show-toplevel') !== resolve(cwd)) throw Error('项目目录不是当前 Git 仓库根目录');
  for (const mode of [[], ['--push']]) {
    const urls = git('remote', 'get-url', ...mode, '--all', 'origin').split('\n');
    if (urls.length !== 1 || !expected.has(urls[0])) throw Error('origin 地址不匹配');
  }
  if (git('branch', '--show-current') !== 'main' ||
      git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}') !== 'origin/main') {
    throw Error('请在跟踪 origin/main 的 main 分支上发布');
  }
  git('merge-base', '--is-ancestor', 'origin/main', 'HEAD');
  const privatePaths = /(^|\/)(?:\.env(?!\.example$)|\.lan-server\/|\.codex-screens\/|\.audit-local\/|docs\/(?:engineering-maintenance|reading-logic-audit)-)|\.(?:pem|key|log)$/i;
  const paths = git('ls-files', '-z').split('\0');
  if (paths.some(path => privatePaths.test(path))) throw Error('索引中含有本地配置、日志或部署记录');
  const added = git('log', '-m', '--name-only', '--format=', '-z', '--no-renames', '--diff-filter=ACMT', 'origin/main..HEAD').split('\0');
  if (added.some(path => privatePaths.test(path))) throw Error('尚未推送的历史中含有本机文件，请先检查提交范围');
  if (remote) {
    const repo = github('');
    if (repo?.id !== repositoryId || repo.full_name !== project) throw Error('GitHub 仓库编号或归属不匹配');
    if (repo.default_branch !== 'main' || repo.archived !== false || repo.private !== false || !repo.permissions?.push) {
      throw Error('默认分支、可见性、归档状态或推送权限已变化，请人工复核。');
    }
    const main = github('/git/ref/heads/main');
    if (main?.ref !== 'refs/heads/main' || main.object?.type !== 'commit' || main.object.sha !== git('rev-parse', 'origin/main')) {
      throw Error('GitHub main 与本机 origin/main 不一致，请先执行 git fetch origin main 并审查变更。');
    }
  }
  return '玄枢 · ' + project + ' · main → origin/main · ' + git('rev-parse', '--short', 'HEAD');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 1 || args[0] !== '--remote')) throw Error('用法：npm run repo:check [-- --remote]');
    const remote = args[0] === '--remote';
    console.log(checkRepository(remote));
    console.log(remote ? 'GitHub #' + repositoryId + ' 与主分支基线均已确认。仍需人工审查待发布内容。'
      : '本地目标匹配。推送前运行 npm run repo:check -- --remote 复核 GitHub。');
  } catch (error) {
    console.error('发布前核对未通过：' + (error.status == null && !error.code ? error.message : '检查 Git 远端、分支和提交历史。'));
    process.exitCode = 1;
  }
}
