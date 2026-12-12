import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// No OS processes, filesystem, port probes, interfaces or HTTP requests in this suite.
const fake = vi.hoisted(() => ({
  files: new Map<string, string>(), modes: new Map<string, number>(), fd: 42,
  exec: vi.fn(), spawn: vi.fn(), connect: vi.fn(), network: vi.fn(), close: vi.fn(),
  output: vi.fn(), signal: vi.fn(), http: vi.fn(), write: vi.fn(),
}));

vi.mock('node:child_process', () => ({ spawn: fake.spawn, execFileSync: fake.exec }));
vi.mock('node:net', () => ({ default: { createConnection: fake.connect } }));
vi.mock('node:os', () => ({ default: { networkInterfaces: fake.network } }));
vi.mock('node:fs', () => {
  const key = (path: string | number) => typeof path === 'number' ? 'server.pid' : path.split('/').at(-1)!;
  return {
    constants: { X_OK: 1 }, accessSync: vi.fn(), mkdirSync: vi.fn(), closeSync: fake.close,
    existsSync: (path: string) => fake.files.has(key(path)),
    lstatSync: (path: string) => key(path) === '.lan-server' || fake.files.has(key(path))
      ? { isDirectory: () => key(path) === '.lan-server', isFile: () => true, nlink: 1 } : undefined,
    chmodSync: (path: string, mode: number) => fake.modes.set(key(path), mode),
    readFileSync: (path: string) => fake.files.get(key(path)),
    writeFileSync(path: string | number, text: string, opts?: { mode: number }) {
      fake.write(key(path));
      if (opts) fake.modes.set(key(path), opts.mode);
      fake.files.set(key(path), text);
    },
    appendFileSync: (path: string, text: string) => fake.files.set(key(path), fake.files.get(key(path)) + text),
    rmSync: (path: string) => fake.files.delete(key(path)),
    openSync(path: string, flags: string, mode: number) {
      if (flags !== 'wx' || fake.files.has(key(path))) throw new Error('busy');
      fake.files.set(key(path), '');
      fake.modes.set(key(path), mode);
      return fake.fd;
    },
  };
});

import { runLan } from '../scripts/lan-server.mjs';
import { runDevGuard } from '../scripts/dev-guard.mjs';
import { lanOptions } from '../scripts/lan-options.mjs';

const pid = 4321;
const sample = 'synthetic-only-A+B';
let alive: boolean;
let listening: boolean;
let owner: boolean;
let child: ReturnType<typeof newChild>;
const newChild = () => Object.assign(new EventEmitter(), {
  pid, exitCode: null as number | null, signalCode: null, unref: vi.fn(), kill: vi.fn(),
});
const output = () => fake.output.mock.calls.flat().join('\n');
const signals = () => fake.signal.mock.calls.filter(([, signal]) => signal !== 0);
const meta = () => JSON.parse(fake.files.get('server.json')!);

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  vi.stubEnv('LAN_HOST', '0.0.0.0');
  vi.stubEnv('LAN_PORT', '3000');
  vi.stubEnv('XUANSHU_AI_ACCESS_TOKEN', sample);
  vi.stubEnv('CODEX_MODEL', undefined);
  vi.stubGlobal('fetch', fake.http);
  vi.spyOn(process, 'kill').mockImplementation(fake.signal);
  vi.spyOn(console, 'log').mockImplementation(fake.output);
  vi.spyOn(console, 'error').mockImplementation(fake.output);
  fake.files.clear();
  fake.modes.clear();
  alive = false;
  owner = true;
  listening = false;
  fake.network.mockReturnValue({ demo: [{ family: 'IPv4', internal: false, address: '192.0.2.9' }] });
  fake.signal.mockImplementation((id, signal) => {
    if (!alive || Math.abs(id) !== pid) throw Object.assign(new Error('gone'), { code: 'ESRCH' });
    if (signal !== 0) alive = listening = false;
    return true;
  });
  fake.exec.mockImplementation((bin: string, args: string[]) => {
    if (bin !== 'lsof') throw new Error('unexpected command');
    if (args.includes('-v')) return '';
    if (args.includes('-t')) return listening && owner ? '4322\n' : '';
    return owner ? 'p4321\ng4321\nf' + args[args.indexOf('-d') + 1] + '\n' : '';
  });
  fake.connect.mockImplementation(() => {
    const socket = Object.assign(new EventEmitter(), { destroy: vi.fn(), setTimeout: vi.fn() });
    void Promise.resolve().then(() => socket.emit(listening ? 'connect' : 'error'));
    return socket;
  });
  fake.spawn.mockImplementation(() => {
    child = newChild();
    child.kill.mockImplementation(() => { alive = listening = false; return true; });
    alive = listening = true;
    void Promise.resolve().then(() => child.emit('spawn'));
    return child;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('LAN switch', () => {
  it.each(['0', '-1', '65536', '1.5', '1e3', ' ', '3000x', ''])('rejects invalid port %s', value => {
    expect(() => lanOptions({ LAN_PORT: value })).toThrow('LAN_PORT');
  });

  it('accepts valid edge ports and refuses to widen an invalid bind address', () => {
    expect(lanOptions({ LAN_PORT: '1' }).port).toBe(1);
    expect(lanOptions({ LAN_PORT: '65535' }).port).toBe(65535);
    expect(() => lanOptions({ LAN_HOST: '127.0.0.2' })).toThrow('LAN_HOST');
  });

  it('keeps ordinary output private and returns exactly one access URL only on demand', async () => {
    await runLan('restart');
    await runLan('status');
    await runLan('start');
    expect(fake.spawn).toHaveBeenCalledOnce();
    expect(fake.spawn.mock.calls[0][2].stdio).toEqual(['ignore', 'ignore', 'ignore', fake.fd]);
    expect(fake.spawn.mock.calls[0][2].env.CODEX_MODEL).toBeUndefined();
    expect(meta()).not.toHaveProperty('accessToken');
    expect(output() + fake.files.get('server.log') + fake.files.get('server.json')).not.toMatch(/synthetic-only|token=/);
    expect(fake.modes.get('.lan-server')).toBe(0o700);
    for (const file of ['server.pid', 'server.json', 'server.log', 'access-token']) {
      expect(fake.modes.get(file)).toBe(0o600);
    }
    for (const [action, host] of [['url', 'localhost'], ['share', '192.0.2.9']]) {
      fake.output.mockClear();
      await runLan(action);
      expect(fake.output).toHaveBeenCalledOnce();
      const url = new URL(output());
      expect(url.origin).toBe('http://' + host + ':3000');
      expect(url.pathname).toBe('/api/ai/access');
      expect(url.searchParams.get('token')).toBe(sample);
      expect(url.searchParams.get('next')).toBe('/');
    }
    await runLan('stop');
    expect(signals()).toEqual([[-pid, 'SIGTERM']]);
    expect([...fake.files.keys()].sort()).toEqual(['access-token', 'server.log']);
    await expect(runLan('url')).rejects.toThrow('not running');
  });

  it('never publishes a loopback-only URL for a phone, and preserves the caller model', async () => {
    vi.stubEnv('LAN_HOST', '127.0.0.1');
    vi.stubEnv('LAN_PORT', '4567');
    vi.stubEnv('CODEX_MODEL', 'custom-synthetic');
    await runLan('start');
    expect(fake.spawn.mock.calls[0][1]).toEqual(['dev', '--hostname', '127.0.0.1', '--port', '4567']);
    expect(fake.spawn.mock.calls[0][2].env.CODEX_MODEL).toBe('custom-synthetic');
    await expect(runLan('share')).rejects.toThrow('No LAN address');
    expect(fake.network).not.toHaveBeenCalled();
    expect(output()).not.toContain('token=');
    fake.output.mockClear();
    await runLan('url');
    expect(new URL(output()).origin).toBe('http://127.0.0.1:4567');
  });

  it('never signals a reused PID or redirects an access URL to it', async () => {
    await runLan('start');
    owner = false;
    for (const action of ['start', 'restart', 'stop', 'status', 'url', 'share']) {
      await expect(runLan(action)).rejects.toThrow('owner');
    }
    expect(signals()).toEqual([]);
    expect(fake.spawn).toHaveBeenCalledOnce();
    expect(output()).not.toContain('token=');
  });

  it('rechecks ownership before escalation, leaving state for retry', async () => {
    await runLan('start');
    fake.signal.mockImplementation((_id, signal) => {
      if (signal === 'SIGTERM') owner = false;
      return true;
    });
    const attempt = expect(runLan('restart')).rejects.toThrow('owner');
    await vi.advanceTimersByTimeAsync(5100);
    await attempt;
    expect(signals()).toEqual([[-pid, 'SIGTERM']]);
    expect(meta().pid).toBe(pid);
    expect(fake.spawn).toHaveBeenCalledOnce();
  });

  it('does not stop a working instance for malformed restart options', async () => {
    await runLan('start');
    vi.stubEnv('LAN_PORT', '0');
    await expect(runLan('restart')).rejects.toThrow('LAN_PORT');
    expect(signals()).toEqual([]);
  });

  it('checks the destination before taking a working server down for a port change', async () => {
    await runLan('start');
    vi.stubEnv('LAN_PORT', '4000');
    await expect(runLan('restart')).rejects.toThrow('already in use');
    expect(signals()).toEqual([]);
    expect(meta().port).toBe(3000);
  });

  it('keeps state when shutdown cannot be confirmed, and accepts a subsequent retry', async () => {
    await runLan('start');
    const normal = fake.signal.getMockImplementation()!;
    fake.signal.mockReturnValue(true);
    const attempt = expect(runLan('stop')).rejects.toThrow('state retained');
    await vi.advanceTimersByTimeAsync(7100);
    await attempt;
    expect(signals()).toEqual([[-pid, 'SIGTERM'], [-pid, 'SIGKILL']]);
    expect(meta().pid).toBe(pid);
    fake.signal.mockImplementation(normal);
    await runLan('stop');
    expect(fake.files.has('server.json')).toBe(false);
  });

  it('recognizes the old switch only by its matching group and open log file', async () => {
    await runLan('start');
    const old = meta();
    delete old.ownerFd;
    fake.files.set('server.json', JSON.stringify({ ...old, accessToken: sample }));
    fake.files.delete('access-token');
    await runLan('stop');
    expect(fake.exec.mock.calls.at(-1)?.[1]).toEqual(expect.arrayContaining(['-d', '1', old.logFile]));
    expect(fake.files.get('access-token')?.trim()).toBe(sample);
    expect(output()).not.toContain('synthetic-only');
  });

  it('cleans up an early exit without signalling a dead process', async () => {
    fake.spawn.mockImplementationOnce(() => {
      const exited = Object.assign(newChild(), { exitCode: 1 });
      void Promise.resolve().then(() => exited.emit('spawn'));
      return exited;
    });
    await expect(runLan('start')).rejects.toThrow('exited before');
    expect(signals()).toEqual([]);
    expect(fake.files.has('server.pid')).toBe(false);
    expect(fake.files.has('server.json')).toBe(false);
  });

  it('rejects another listener before launch', async () => {
    listening = true;
    await expect(runLan('start')).rejects.toThrow('already in use');
    expect(fake.spawn).not.toHaveBeenCalled();
    expect(signals()).toEqual([]);
  });

  it('releases the launch slot after spawn errors', async () => {
    fake.spawn.mockImplementationOnce(() => {
      const failed = new EventEmitter();
      void Promise.resolve().then(() => failed.emit('error', new Error('spawn failed')));
      return failed;
    });
    await expect(runLan('start')).rejects.toThrow('spawn failed');
    expect(fake.close).toHaveBeenCalledWith(fake.fd);
    expect(fake.files.has('server.pid')).toBe(false);
    await runLan('start');
    expect(meta().pid).toBe(pid);
  });

  it('rolls back via the original child handle on a metadata write failure', async () => {
    fake.write.mockImplementation(key => {
      if (key === 'server.json') throw new Error('write failed');
    });
    await expect(runLan('start')).rejects.toThrow('write failed');
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    expect(signals()).toEqual([]);
    expect(fake.files.has('server.pid')).toBe(false);
    expect(fake.files.has('server.json')).toBe(false);
    expect(fake.close).toHaveBeenCalledWith(fake.fd);
  });

  it('uses only the fresh child handle if the owner check fails during launch', async () => {
    fake.exec.mockImplementation((_bin, args) => args.includes('-t') ? '4322\n' : '');
    await expect(runLan('start')).rejects.toThrow('owner');
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    expect(signals()).toEqual([]);
    expect(fake.files.has('server.pid')).toBe(false);
    expect(output()).not.toContain('Ready.');
  });

  it('rolls back a startup timeout and never reports an unowned port as ready', async () => {
    fake.exec.mockImplementation((_bin, args) => args.includes('-Fpgf') ? 'p4321\ng4321\nf3\n' : '');
    const attempt = expect(runLan('start')).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(31000);
    await attempt;
    expect(signals()).toEqual([[-pid, 'SIGTERM']]);
    expect(fake.files.has('server.pid')).toBe(false);
    expect(output()).not.toContain('Ready.');
  });
});

describe('development guard', () => {
  const options: NodeJS.ProcessEnv = {
    NODE_ENV: 'test',
    LAN_HOST: '127.0.0.1', LAN_PORT: '3100',
    DEV_GUARD_URL: 'http://127.0.0.1:3100/bazi?token=' + sample,
    DEV_GUARD_STARTUP_GRACE_MS: '0', DEV_GUARD_INTERVAL_MS: '100',
    DEV_GUARD_FAILURES: '1', DEV_GUARD_RESTART_DELAY_MS: '100',
  };

  it('serializes probes, waits for exit before restart and never logs access URLs', async () => {
    let rejectProbe!: (reason: Error) => void;
    fake.http.mockImplementation(() => new Promise((_resolve, reject) => { rejectProbe = reject; }));
    fake.signal.mockReturnValue(true);
    const shutdown = runDevGuard(options);
    expect(fake.spawn.mock.calls[0][1]).toEqual(['run', 'dev', '--', '--hostname', '127.0.0.1', '--port', '3100']);
    expect(fake.spawn.mock.calls[0][2].stdio).toBe('ignore');
    await vi.advanceTimersByTimeAsync(400);
    expect(fake.http).toHaveBeenCalledOnce();
    rejectProbe(new Error('failed ' + sample));
    await vi.advanceTimersByTimeAsync(400);
    expect(signals()).toEqual([[-pid, 'SIGTERM']]);
    expect(fake.spawn).toHaveBeenCalledOnce();
    child.emit('exit', 1);
    await vi.advanceTimersByTimeAsync(110);
    expect(fake.spawn).toHaveBeenCalledTimes(2);
    shutdown();
    child.emit('exit', 0);
    await vi.advanceTimersByTimeAsync(200);
    expect(fake.spawn).toHaveBeenCalledTimes(2);
    expect(output()).not.toMatch(/token=|synthetic-only/);
  });

  it('cancels a queued restart after a spontaneous exit without signalling its old PID', async () => {
    const shutdown = runDevGuard(options);
    child.emit('exit', 1);
    shutdown();
    await vi.advanceTimersByTimeAsync(500);
    expect(fake.spawn).toHaveBeenCalledOnce();
    expect(signals()).toEqual([]);
  });

  it('does not keep a timer or print the raw error on a failed launch', () => {
    const previous = process.exitCode;
    try {
      fake.spawn.mockImplementationOnce(() => { throw new Error('spawn ' + sample); });
      runDevGuard(options);
      expect(vi.getTimerCount()).toBe(0);
      expect(output()).not.toContain(sample);
      expect(process.exitCode).toBe(1);
    } finally {
      process.exitCode = previous;
    }
  });

  it('discards a late result when a new child is already running', async () => {
    let resolveProbe!: (response: { status: number }) => void;
    fake.http.mockImplementation(() => new Promise(resolve => { resolveProbe = resolve; }));
    const shutdown = runDevGuard(options);
    await vi.advanceTimersByTimeAsync(101);
    child.emit('exit', 1);
    await vi.advanceTimersByTimeAsync(105);
    resolveProbe({ status: 500 });
    await vi.advanceTimersByTimeAsync(10);
    expect(fake.spawn).toHaveBeenCalledTimes(2);
    expect(signals()).toEqual([]);
    shutdown();
    child.emit('exit', 0);
  });
});
