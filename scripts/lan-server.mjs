import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { accessSync, appendFileSync, chmodSync, closeSync, constants, existsSync, lstatSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LanOptionError, lanOptions, validPort } from './lan-options.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stateDir = path.join(root, '.lan-server');
const pidFile = path.join(stateDir, 'server.pid');
const metaFile = path.join(stateDir, 'server.json');
const logFile = path.join(stateDir, 'server.log');
const accessTokenFile = path.join(stateDir, 'access-token');

const nextBin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'next.cmd' : 'next');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
class SwitchError extends Error {}
class UnknownOwner extends SwitchError {}

function ensureStateDir() {
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  if (!lstatSync(stateDir).isDirectory()) throw new SwitchError('Invalid LAN state directory.');
  chmodSync(stateDir, 0o700);
  for (const file of [pidFile, metaFile, logFile, accessTokenFile]) {
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat) continue;
    if (!stat.isFile() || stat.nlink !== 1) throw new SwitchError('Invalid LAN state file.');
    chmodSync(file, 0o600);
  }
}

function readPid() {
  if (!existsSync(pidFile)) return null;
  const text = readFileSync(pidFile, 'utf8').trim();
  const value = Number(text);
  if (!/^\d+$/.test(text) || value <= 1 || value > 2147483647) {
    throw new SwitchError('LAN switch is busy or its PID record is invalid.');
  }
  return value;
}

function readMeta() {
  if (!existsSync(metaFile)) return {};
  try {
    return JSON.parse(readFileSync(metaFile, 'utf8')) ?? {};
  } catch {
    return {};
  }
}

function persistAccessToken(value) {
  const token = typeof value === 'string' ? value.trim() : '';
  if (!token) return;
  writeFileSync(accessTokenFile, `${token}\n`, { mode: 0o600 });
  chmodSync(accessTokenFile, 0o600);
}

function storedToken() {
  return existsSync(accessTokenFile) ? readFileSync(accessTokenFile, 'utf8').trim() : '';
}

function removeState(pid) {
  if (readPid() !== pid) throw new SwitchError('LAN state changed; retry the command.');
  if (!existsSync(accessTokenFile)) persistAccessToken(readMeta().accessToken);
  rmSync(metaFile, { force: true });
  rmSync(pidFile, { force: true });
}

function isAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw new SwitchError('Unable to confirm LAN process status.');
  }
}

function inspect(args) {
  return execFileSync('lsof', ['-nP', '-a', ...args], {
    encoding: 'utf8', timeout: 2500, stdio: ['ignore', 'pipe', 'ignore'],
  }).trim().split('\n');
}

function requireOwner(pid) {
  const meta = readMeta();
  if (readPid() === pid && meta.pid === pid && validPort(meta.port)
    && ['127.0.0.1', '0.0.0.0'].includes(meta.hostname)) {
    // New launches inherit this particular PID file on fd 3. Older ones held server.log on stdout.
    const legacy = meta.ownerFd === undefined && meta.logFile === logFile;
    const fd = legacy ? '1' : '3';
    try {
      const fields = inspect(['-p', String(pid), '-d', fd, '-Fpgf', '--', legacy ? logFile : pidFile]);
      if (fields.includes('p' + pid) && fields.includes('g' + pid) && fields.includes('f' + fd)) return meta;
    } catch { /* A missing descriptor or unavailable inspector cannot prove ownership. */ }
  }
  throw new UnknownOwner('Cannot verify the LAN server owner. Refusing to act on this PID.');
}

function ownsListener(pid, targetPort) {
  try {
    return inspect(['-g', String(pid), '-iTCP:' + targetPort, '-sTCP:LISTEN', '-t']).some(line => /^\d+$/.test(line));
  } catch {
    return false;
  }
}

function localUrls(meta) {
  const serverPort = meta.port;
  if (meta.hostname === '127.0.0.1') {
    return { local: `http://127.0.0.1:${serverPort}`, lan: [] };
  }
  const addresses = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family !== 'IPv4' || entry.internal || entry.address.startsWith('169.254.')) continue;
      addresses.push(entry.address);
    }
  }

  return {
    local: `http://localhost:${serverPort}`,
    lan: [...new Set(addresses)].map(address => `http://${address}:${serverPort}`),
  };
}

function accessUrl(baseUrl, accessToken) {
  if (!accessToken) return baseUrl;
  const params = new URLSearchParams({ token: accessToken, next: '/' });
  return `${baseUrl}/api/ai/access?${params}`;
}

function printUrls(meta) {
  const urls = localUrls(meta);
  console.log(`Local: ${urls.local}`);
  console.log('本机授权地址：npm run --silent lan:url');
  if (urls.lan.length === 0) return;

  for (const url of urls.lan) {
    console.log(`LAN:   ${url}`);
  }
  console.log('手机授权地址：npm run --silent lan:share（仅限可信设备）');
}

function checkPort(host, targetPort, timeoutMs = 1000) {
  return new Promise(resolve => {
    const socket = net.createConnection({ host, port: targetPort });
    const done = value => {
      socket.destroy();
      resolve(value);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function ready(pid, meta) {
  return await checkPort('127.0.0.1', meta.port, 800) && ownsListener(pid, meta.port);
}

async function waitForExit(pid, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  do {
    if (!isAlive(pid) && !isAlive(-pid)) return true;
    await delay(250);
  } while (Date.now() < deadline);
  return !isAlive(pid) && !isAlive(-pid);
}

async function terminate(pid) {
  for (const [signal, timeout] of [['SIGTERM', 5000], ['SIGKILL', 2000]]) {
    if (isAlive(pid)) {
      requireOwner(pid);
      try {
        process.kill(-pid, signal);
      } catch (error) {
        if (error.code !== 'ESRCH') throw new SwitchError('Could not stop the LAN server; state retained.');
      }
    }
    if (await waitForExit(pid, timeout)) {
      removeState(pid);
      return;
    }
  }
  throw new SwitchError('LAN server exit not confirmed; state retained. Retry lan:stop.');
}

function preflight() {
  try {
    accessSync(nextBin, constants.X_OK);
    execFileSync('lsof', ['-v'], { stdio: 'ignore', timeout: 2500 });
  } catch {
    throw new SwitchError('Next.js and lsof are required to manage the LAN server.');
  }
}

async function requireFreePort(port) {
  if (await checkPort('127.0.0.1', port)) {
    throw new SwitchError(`Port ${port} is already in use by another process.`);
  }
}

async function rollbackLaunch(child, recorded) {
  if (recorded) {
    try {
      await terminate(child.pid);
      return;
    } catch (error) {
      if (!(error instanceof UnknownOwner) || child.exitCode !== null || child.signalCode !== null) throw error;
    }
  }
  // Only this invocation owns the original handle. Never fall back to a PID from disk.
  if (child?.pid && child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM');
    if (!await waitForExit(child.pid, 5000)) throw new SwitchError('Startup rollback incomplete; state retained.');
  }
  if (recorded) return removeState(child.pid);
  if (child?.pid) rmSync(metaFile, { force: true });
  rmSync(pidFile, { force: true });
}

async function start({ port, hostname }) {
  const pid = readPid();
  if (pid && isAlive(pid)) {
    const meta = requireOwner(pid);
    if (meta.port !== port || meta.hostname !== hostname) {
      throw new SwitchError('LAN server uses a different host or port. Use lan:restart to change it.');
    }
    if (!await ready(pid, meta)) throw new SwitchError('LAN server is not ready. Retry or use lan:restart.');
    console.log(`LAN server is already running (pid ${pid}).`);
    printUrls(meta);
    return;
  }
  if (pid) await terminate(pid);
  await requireFreePort(port);

  const fd = openSync(pidFile, 'wx', 0o600);
  let child;
  let recorded = false;
  try {
    const mode = process.env.LAN_MODE === 'start' ? 'start' : 'dev';
    const aiProvider = process.env.XUANSHU_AI_PROVIDER || process.env.AI_PROVIDER || 'codex';
    const codexModel = process.env.CODEX_MODEL || process.env.CODEX_CLI_MODEL;
    const codexReasoningEffort = process.env.CODEX_REASONING_EFFORT || process.env.CODEX_MODEL_REASONING_EFFORT;
    const existing = storedToken();
    const accessToken = process.env.XUANSHU_AI_ACCESS_TOKEN?.trim() || existing || randomBytes(24).toString('base64url');
    // Next dev logs raw request URLs. Keep only switch lifecycle events in the log.
    writeFileSync(logFile, `${new Date().toISOString()} Starting on port ${port}.\n`, { mode: 0o600 });
    child = spawn(nextBin, [mode, '--hostname', hostname, '--port', String(port)], {
      cwd: root,
      detached: true,
      env: { ...process.env, AI_PROVIDER: aiProvider, XUANSHU_AI_ACCESS_TOKEN: accessToken },
      stdio: ['ignore', 'ignore', 'ignore', fd],
    });
    await once(child, 'spawn');
    child.unref();
    const useCodex = ['codex', 'codex-cli', 'openai-codex'].includes(aiProvider);
    const meta = {
      pid: child.pid, ownerFd: 3, port, hostname, mode, aiProvider,
      codexModel: useCodex ? codexModel : undefined,
      codexReasoningEffort: useCodex ? codexReasoningEffort : undefined,
      startedAt: new Date().toISOString(), logFile,
    };
    writeFileSync(fd, `${child.pid}\n`);
    if (accessToken !== existing) persistAccessToken(accessToken);
    writeFileSync(metaFile, JSON.stringify(meta, null, 2), { mode: 0o600 });
    recorded = true;
    console.log(`Starting LAN server (pid ${child.pid})...`);
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null || !isAlive(child.pid)) {
        throw new SwitchError('LAN server exited before it was ready.');
      }
      if (await ready(child.pid, meta)) {
        requireOwner(child.pid);
        appendFileSync(logFile, `${new Date().toISOString()} Ready.\n`);
        console.log('Ready.');
        printUrls(meta);
        console.log(`Log: ${logFile}`);
        return;
      }
      await delay(500);
    }
    throw new SwitchError('LAN server startup timed out.');
  } catch (error) {
    await rollbackLaunch(child, recorded);
    if (existsSync(logFile)) appendFileSync(logFile, `${new Date().toISOString()} Startup failed.\n`);
    throw error;
  } finally {
    closeSync(fd);
  }
}

async function stop() {
  const pid = readPid();
  if (!pid) {
    console.log('LAN server is not running.');
    return;
  }
  await terminate(pid);
  console.log('Stopped.');
}

async function status() {
  const pid = readPid();
  if (pid && isAlive(pid)) {
    const meta = requireOwner(pid);
    if (!await ready(pid, meta)) throw new SwitchError('LAN server is not ready.');
    console.log(`LAN server is running (pid ${pid}, port ${meta.port}).`);
    printUrls(meta);
    console.log(`Log: ${logFile}`);
    return;
  }
  const { port } = lanOptions(process.env);
  if (await checkPort('127.0.0.1', port)) {
    console.log(`Port ${port} is responding, but it was not started by this LAN switch.`);
    return;
  }
  console.log('LAN server is not running.');
}

async function printAccessUrl(share) {
  const pid = readPid();
  if (!isAlive(pid)) throw new SwitchError('LAN server is not running.');
  const meta = requireOwner(pid);
  if (!await ready(pid, meta)) throw new SwitchError('LAN server is not ready.');
  const urls = localUrls(meta);
  const url = share ? urls.lan[0] : urls.local;
  if (!url) throw new SwitchError('No LAN address is available for sharing.');
  const token = meta.accessToken || storedToken();
  if (!token) throw new SwitchError('Missing LAN access information. Restart the server.');
  console.log(accessUrl(url, token));
}

export async function runLan(action) {
  ensureStateDir();
  switch (action) {
    case 'start':
    case 'restart': {
      const options = lanOptions(process.env);
      preflight();
      if (action === 'restart') {
        if (readPid() && readMeta().port !== options.port) await requireFreePort(options.port);
        await stop();
      }
      return start(options);
    }
    case 'stop': return stop();
    case 'status': return status();
    case 'url': return printAccessUrl(false);
    case 'share': return printAccessUrl(true);
    default: throw new SwitchError('Use one of: start, stop, restart, status, url, share');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await runLan(process.argv[2] || 'status');
  } catch (error) {
    console.error(error instanceof SwitchError || error instanceof LanOptionError ? error.message : 'LAN switch failed. Check local permissions and retry.');
    process.exitCode = 1;
  }
}
