import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Check native wiring without launching an app, probing a port or reading local server state.
const source = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const swift = source('scripts/mac/XuanshuLocalApp.swift');
const legacy = source('scripts/mac/xuanshu-switch.applescript');
const manifest = JSON.parse(source('package.json'));

describe('Mac switch contracts', () => {
  it('checks the renamed project even when using the old directory', () => {
    expect(manifest).toMatchObject({ name: 'xuanshu', repository: 'github:lgch3136/xuanshu' });
    for (const launcher of [swift, legacy]) {
      expect(launcher).toContain('"' + manifest.name + '"');
      expect(launcher).toContain('"' + manifest.repository + '"');
      expect(launcher).toContain('/scripts/lan-server.mjs');
    }
    expect(swift).toContain('manifest.isXuanshu,');
    expect(legacy).toMatch(/"ziwei-doushu"\s+if not my isXuanshuProject\(projectDir\)/);
    expect(legacy).toMatch(/on runLan[^\n]+\s+if not my isXuanshuProject\(projectDir\) then error/);
  });

  it('uses the reported local origin, not a default port or the authenticated link, for HEAD', () => {
    expect(swift).not.toContain('3000');
    expect(swift).toContain('hasPrefix("Local: ")');
    expect(swift).toContain('let port = local.port');
    expect(swift).toContain('URL(string: "http://\\(host):\\(port)/")');
    expect(swift).toContain('URLRequest(url: server.healthURL');
    expect(swift).toContain('request.httpShouldHandleCookies = false');
    expect(swift).toContain('request.httpMethod = "HEAD"');
  });

  it('requires an advertised LAN origin before offering or copying a mobile link', () => {
    expect(swift).toContain('host == "localhost", line.hasPrefix("LAN:")');
    expect(swift).toContain('shareButton.isHidden = server.shareOrigins.isEmpty');
    expect(swift).toContain('guard let server = addresses, !server.shareOrigins.isEmpty');
    expect(swift).toContain('server.accessURL(result, share: true)');
    expect(legacy).toContain('localBase starts with "http://127."');
    expect(legacy).toContain('if mobileBase is not "" then set actions');
    expect(legacy).toMatch(/mobileUrl does not start with \(mobileBase .*then error [^\n]+\s+set the clipboard/);
  });

  it('does not acknowledge a failed stop or let a stale probe restart the service', () => {
    expect(swift).toContain('let result = self.runNpmScript("lan:stop")');
    expect(swift).toContain('result.succeeded ? .approved : .failed');
    expect(swift).toContain('reply(toApplicationShouldTerminate: result.succeeded)');
    expect(swift).toMatch(/shutdown = \.stopping\s+stopHealthMonitoring\(\)/);
    expect(swift).toContain('self.addresses === server else { return }');
    expect(legacy).toMatch(/"lan:stop"\)\s+on error\s+display dialog [^\n]+\s+return\s+end try\s+display notification/);
  });
});
