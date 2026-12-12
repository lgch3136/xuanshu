import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const project = 'lgch3136/xuanshu';
const cwd = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const expected = new Set(['https://github.com/', 'git@github.com:', 'ssh://git@github.com/']
  .flatMap(prefix => [prefix + project, prefix + project + '.git']));

try {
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
  console.log('玄枢 · ' + project + ' · main → origin/main · ' + git('rev-parse', '--short', 'HEAD'));
  console.log('本地目标匹配。推送前仍需刷新远端并审查待发布内容。');
} catch (error) {
  console.error('发布前核对未通过：' + (error.status == null ? error.message : '检查 Git 远端、分支和提交历史。'));
  process.exitCode = 1;
}
