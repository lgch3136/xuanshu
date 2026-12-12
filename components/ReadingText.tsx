import { memo, type ReactNode } from 'react';
import { lexer, type Token, type Tokens } from 'marked';

// Render a small, text-only vocabulary. Never evaluate model HTML or load its URLs.
function render(tokens: Token[], depth = 0): ReactNode[] {
  return tokens.map((token, i) => {
    if (depth > 10) return token.raw;
    const children = () => render('tokens' in token && token.tokens ? token.tokens : [], depth + 1);
    switch (token.type) {
      case 'heading': return <h4 key={i}>{children()}</h4>;
      case 'paragraph': return <p key={i}>{children()}</p>;
      case 'strong': return <strong key={i}>{children()}</strong>;
      case 'em': return <em key={i}>{children()}</em>;
      case 'br': return <br key={i} />;
      case 'hr': return <hr key={i} />;
      case 'blockquote': return <blockquote key={i}>{children()}</blockquote>;
      case 'list': {
        const list = token as Tokens.List;
        const items = list.items.map((item, j) => <li key={j}>{render(item.tokens, depth + 1)}</li>);
        return list.ordered ? <ol key={i} start={Number(list.start) || 1}>{items}</ol> : <ul key={i}>{items}</ul>;
      }
      case 'table': {
        const table = token as Tokens.Table;
        return <div key={i} className="reading-table"><table>
          <thead><tr>{table.header.map((cell, j) => <th key={j}>{render(cell.tokens, depth + 1)}</th>)}</tr></thead>
          <tbody>{table.rows.map((row, j) => <tr key={j}>{row.map((cell, k) =>
            <td key={k}>{render(cell.tokens, depth + 1)}</td>)}</tr>)}</tbody>
        </table></div>;
      }
      case 'link': return children();
      case 'image': case 'escape': case 'codespan': case 'code': return token.text;
      case 'text': return token.tokens?.length ? children() : token.text;
      case 'space': case 'def': return null;
      default: return token.raw;
    }
  });
}

export default memo(function ReadingText({ text }: { text: string }) {
  const normalized = text.replace(/^(?:\*\*)?【([^\n】]{1,45})】(?:\*\*)?\s*$/gm, '### $1\n');
  let content: ReactNode;
  try { content = render(lexer(normalized, { gfm: true, breaks: true })); }
  catch { content = <p>{text}</p>; }
  return <div className="reading-text">{content}</div>;
});
