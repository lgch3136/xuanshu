import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ReadingText from '@/components/ReadingText';
import { buildReadingBody, changeScope, readingMessages, type ReadingTurn } from '@/lib/ai/reading-thread';

function turn(id: string, status: ReadingTurn['status'] = 'complete'): ReadingTurn {
  return { question: { prompt: '问' + id }, answer: '答' + id, scope: '本命', status };
}

describe('chart-aware conversation', () => {
  it('does not share private offline prompts or unrelated earlier history after switching to a model', () => {
    const thread = [turn('之前'), { ...turn('本地'), localOnly: true }];
    expect(readingMessages(thread, { prompt: '新问题' })).toEqual([{ role: 'user', content: '新问题' }]);
    expect(readingMessages([...thread, turn('新')], { prompt: '继续' }).map(m => m.content)).toEqual(['问新', '答新', '继续']);
  });

  it('keeps an interrupted answer visible, not in the model prompt for the next date', () => {
    const original = [turn('甲'), turn('乙', 'receiving')];
    const changed = changeScope(changeScope(original, '五月'), '六月');
    expect(original[1].status).toBe('receiving');
    expect(changed).toEqual([turn('甲'), turn('乙', 'stopped'), { change: '六月' }]);
    expect(readingMessages(changed, { prompt: '这一月呢' })).toEqual([
      { role: 'user', content: '[解读范围变更] 六月' }, { role: 'user', content: '这一月呢' },
    ]);
    expect(changeScope([], '五月')).toEqual([]);
  });

  it('keeps two recent complete pairs with no orphaned answers or failed turns', () => {
    const history = [turn('甲'), turn('乙', 'failed'), turn('丙'), turn('丁'), turn('戊', 'stopped')];
    expect(readingMessages(history, { prompt: '再问' }).map(m => m.content)).toEqual(['问丙', '答丙', '问丁', '答丁', '再问']);
    expect(readingMessages([{ change: '流月' }, ...history], { prompt: '再问' }).map(m => m.content))
      .toEqual(['[解读范围变更] 流月', '问丙', '答丙', '问丁', '答丁', '再问']);
  });

  it('sends the selected branch even for 子, preserving the active layer and the original object', () => {
    const data = { readingContext: { view: 'hecan', activeScope: 'liunian' } };
    expect(buildReadingBody(data, { prompt: '看子位', focusBranch: 0 }, []))
      .toMatchObject({ readingContext: { ...data.readingContext, focusBranch: 0 } });
    expect(data.readingContext).not.toHaveProperty('focusBranch');
    expect(buildReadingBody({}, { prompt: '不限定宫位' }, [])).not.toHaveProperty('readingContext');
  });
});

describe('reading typography', () => {
  const render = (text: string) => renderToStaticMarkup(React.createElement(ReadingText, { text }));
  it('renders paragraphs, Chinese headings, numbered lists and tables', () => {
    const markup = render('【事业】\n\n先看**官禄**。\n\n1. 甲\n2. 乙\n\n|时期|依据|\n|---|---|\n|本命|地支|');
    expect(markup).toContain('<h4>事业</h4>');
    expect(markup).toContain('<strong>官禄</strong>');
    expect(markup).toContain('<li>乙</li>');
    expect(markup).toContain('<th>时期</th>');
  });
  it('does not turn returned text into network requests, links or raw HTML', () => {
    const markup = render('[依据](https://example.org) ![图](https://example.org/icon)\n\n<button>无效</button>');
    expect(markup).not.toMatch(/<a |<img|<button|https:/);
    expect(markup).toContain('依据');
    expect(markup).toContain('图');
  });
});
