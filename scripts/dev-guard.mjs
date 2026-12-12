import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanOptions } from './lan-options.mjs';

function stamp(message) {
  const time = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  console.log(`[dev:guard ${time}] ${message}`);
}

export function runDevGuard(env = process.env) {
  const target = env.DEV_GUARD_URL ? new URL(env.DEV_GUARD_URL) : null;
  const { port, hostname } = lanOptions(env, env.PORT ?? (target?.port || '3000'));
  const url = target ?? new URL(`http://127.0.0.1:${port}/bazi`);
  const intervalMs = Number(env.DEV_GUARD_INTERVAL_MS || 5000);
  const startupGraceMs = Number(env.DEV_GUARD_STARTUP_GRACE_MS || 30000);
  const timeoutMs = Number(env.DEV_GUARD_TIMEOUT_MS || 4500);
  const restartDelayMs = Number(env.DEV_GUARD_RESTART_DELAY_MS || 1500);
  const maxFailures = Number(env.DEV_GUARD_FAILURES || 2);

  let child;
  let startedAt;
  let failures;
  let probe;
  let restartTimer;
  let exitTimer;
  let stopping = false;
  let shuttingDown = false;

  function fail() {
    stamp('unable to start or confirm exit; automatic restarts disabled');
    shuttingDown = true;
    clearInterval(healthTimer);
    clearTimeout(restartTimer);
    clearTimeout(exitTimer);
    probe?.abort();
    process.exitCode = 1;
  }

  function startDev() {
    if (shuttingDown || child) return;
    startedAt = Date.now();
    failures = 0;
    stopping = false;
    // Never forward Next's request lines (including access URLs) to the guard log.
    let current;
    try {
      current = spawn('npm', ['run', 'dev', '--', '--hostname', hostname, '--port', String(port)], {
        cwd: process.cwd(), detached: process.platform !== 'win32', env, stdio: 'ignore',
      });
    } catch {
      fail();
      return;
    }
    child = current;
    current.once('error', fail);
    current.once('exit', () => {
      if (child !== current) return;
      clearTimeout(exitTimer);
      child = undefined;
      probe?.abort();
      if (shuttingDown) return;
      stamp('dev server exited; waiting to restart');
      restartTimer = setTimeout(startDev, restartDelayMs);
    });
  }

  function stopDev(signal) {
    const current = child;
    if (!current || stopping) return;
    stopping = true;
    probe?.abort();
    const send = value => {
      if (child !== current || current.exitCode !== null || current.signalCode !== null) return;
      if (!Number.isInteger(current.pid) || current.pid <= 1) return fail();
      try {
        if (process.platform === 'win32') current.kill(value);
        else process.kill(-current.pid, value);
      } catch (error) {
        if (error.code !== 'ESRCH') return fail();
      }
      return true;
    };
    if (!send(signal)) return;
    exitTimer = setTimeout(() => {
      if (child !== current) return;
      if (!send('SIGKILL')) return;
      exitTimer = setTimeout(() => { if (child === current) fail(); }, 2000);
    }, 5000);
  }

  async function checkHealth() {
    const current = child;
    if (!current || probe || stopping || shuttingDown || Date.now() - startedAt < startupGraceMs) return;
    const controller = new AbortController();
    probe = controller;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let healthy = false;
    try {
      const response = await fetch(url, { method: 'HEAD', signal: controller.signal });
      healthy = response.status < 500 && response.status !== 404;
    } catch {
      // A request error can contain credentials from the configured URL.
    } finally {
      clearTimeout(timer);
      probe = undefined;
    }
    if (child !== current || stopping || shuttingDown) return;
    if (healthy) {
      if (failures) stamp('health check recovered');
      failures = 0;
    } else {
      failures += 1;
      stamp(`health check failed (${failures}/${maxFailures})`);
      if (failures >= maxFailures) stopDev('SIGTERM');
    }
  }

  function shutdown(signal = 'SIGTERM') {
    shuttingDown = true;
    clearInterval(healthTimer);
    clearTimeout(restartTimer);
    probe?.abort();
    stopDev(signal);
  }

  stamp(`watching dev server on port ${port}`);
  const healthTimer = setInterval(checkHealth, intervalMs);
  startDev();
  return shutdown;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const shutdown = runDevGuard();
    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));
  } catch {
    stamp('invalid configuration or dev server launch failed');
    process.exitCode = 1;
  }
}
