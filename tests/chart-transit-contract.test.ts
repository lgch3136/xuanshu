import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { POST as postTransit } from '@/app/api/ziwei/transit/route';
import { famousReferenceToBirthInfo, getFamousReference } from '@/lib/references';
import { parseZiweiBirthInfo } from '@/lib/ziwei/request';
import { generateZiweiTransitLayer } from '@/lib/ziwei/transit';
import type { BirthInfo, ZiweiTransitLayer } from '@/lib/ziwei/types';

const target = { year: 2030, month: 8, day: 13, hour: 23, minute: 30 };
const scopes = ['liuyue', 'liuri', 'liushi'] as const;

// Execute the real request effect without mounting the board or copying its payload logic.
function loadRequestEffect(context: Record<string, unknown>): () => () => void {
  const filename = new URL('../components/ChartBoard.tsx', import.meta.url);
  const source = ts.createSourceFile(filename.pathname, readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const effects: ts.ArrowFunction[] = [];
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'useEffect') {
      const callback = node.arguments[0];
      if (callback && ts.isArrowFunction(callback)) {
        let callsTransit = false;
        function findFetch(child: ts.Node) {
          if (ts.isCallExpression(child) && ts.isIdentifier(child.expression) && child.expression.text === 'fetch'
            && child.arguments[0] && ts.isStringLiteral(child.arguments[0])
            && child.arguments[0].text === '/api/ziwei/transit') callsTransit = true;
          ts.forEachChild(child, findFetch);
        }
        findFetch(callback);
        if (callsTransit) effects.push(callback);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  expect(effects).toHaveLength(1);
  const compiled = ts.transpileModule(`exports.run = ${effects[0].getText(source)};`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports: { run?: () => () => void } = {};
  runInNewContext(compiled.outputText, { ...context, exports, AbortController }, { filename: filename.pathname });
  return exports.run!;
}

const localBirth: BirthInfo = {
  year: 1988, month: 2, day: 15, hour: 12, gender: 'male',
  clockHour: 0, clockMinute: 5, longitude: 104.07, sourceTimePrecision: 'minute',
};

describe('ChartBoard transit request contract', () => {
  it.each([
    ['midnight longitude correction', localBirth],
    ['shichen precision', { ...localBirth, sourceTimePrecision: 'shichen' as const }],
    ['overseas reference clock', famousReferenceToBirthInfo(getFamousReference('steve-jobs')!)],
    ['unknown birth time', { ...localBirth, unknownTime: true, sourceTimePrecision: 'unknown' as const }],
  ] as const)('preserves the natal input through the actual caller and API: %s', async (_label, birth) => {
    const parsed = parseZiweiBirthInfo(birth);
    if ('error' in parsed) throw new Error(parsed.error);
    const birthInfo = parsed.birthInfo;
    const requests: Record<string, unknown>[] = [];
    const errors: Record<string, string> = {};
    const layers: Record<string, ZiweiTransitLayer> = {};
    const fetch = vi.fn((url: string, init: RequestInit) => {
      requests.push(JSON.parse(String(init.body)));
      return postTransit(new Request(`http://localhost${url}`, init));
    });
    const effect = loadRequestEffect({
      chart: { birthInfo },
      timeView: 'hecan', requiredTransitSignature: scopes.join(','), requiredTransitScopes: scopes,
      transitRequestKeys: Object.fromEntries(scopes.map(scope => [scope, scope])), requiredTransitKeys: scopes,
      targetMoment: target, exactLiunian: true, selectedDaXian: null,
      transitCacheRef: { current: new Map() }, fetch,
      setTransitLoadingKeys: vi.fn(),
      setTransitErrors: (update: (current: typeof errors) => typeof errors) => Object.assign(errors, update(errors)),
      setTransitLayers: (update: (current: typeof layers) => typeof layers) => Object.assign(layers, update(layers)),
    });
    const cleanup = effect();
    try {
      expect(fetch).toHaveBeenCalledTimes(scopes.length);
      await vi.waitFor(() => expect(Object.keys(layers)).toHaveLength(scopes.length));
      expect(errors).toEqual({});
      for (const [index, scope] of scopes.entries()) {
        expect(requests[index]).toMatchObject({
          ...JSON.parse(JSON.stringify(birthInfo)), scope,
          targetYear: target.year, targetMonth: target.month, targetDay: target.day,
          targetHour: target.hour, targetMinute: target.minute,
        });
        expect(parseZiweiBirthInfo(requests[index])).toEqual({ birthInfo });
        expect(layers[scope]).toEqual(generateZiweiTransitLayer(birthInfo, { scope, ...target }));
      }
    } finally {
      cleanup();
    }
  });
});
