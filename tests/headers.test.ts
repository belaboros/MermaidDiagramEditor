import { describe, expect, it } from 'vitest';
import { hasAcceptedExtension, stripHeaders } from '../src/headers';

describe('stripHeaders', () => {
  it('removes a leading front-matter block', () => {
    expect(stripHeaders('---\ntitle: t\n---\nflowchart LR\nA')).toBe('flowchart LR\nA');
  });

  it('removes front-matter after leading blank lines and with CRLF endings', () => {
    expect(stripHeaders('\r\n---\r\ntitle: t\r\n---\r\nflowchart LR\r\nA')).toBe('flowchart LR\r\nA');
  });

  it('keeps a --- that is not at the start', () => {
    const text = 'flowchart LR\nA\n---\nB';
    expect(stripHeaders(text)).toBe(text);
  });

  it('removes a single-line init directive', () => {
    const out = stripHeaders("%%{init: {'theme':'dark'}}%%\nflowchart LR\nA");
    expect(out).not.toContain('%%{');
    expect(out.trim()).toBe('flowchart LR\nA');
  });

  it('removes a multi-line directive', () => {
    const out = stripHeaders("%%{\n  init: {'theme':'dark'}\n}%%\nflowchart LR\nA");
    expect(out).not.toContain('init');
    expect(out.trim()).toBe('flowchart LR\nA');
  });

  it('removes directives that appear mid-document', () => {
    const out = stripHeaders('flowchart LR\nA --> B\n%%{init: {}}%%\nB --> C');
    expect(out).toBe('flowchart LR\nA --> B\n\nB --> C');
  });

  it('keeps %% comments', () => {
    const text = 'flowchart LR\n%% a comment\nA';
    expect(stripHeaders(text)).toBe(text);
  });

  it('does not modify the original string', () => {
    const text = '---\ntitle: t\n---\n%%{init: {}}%%\nflowchart LR\nA';
    const copy = text.slice();
    stripHeaders(text);
    expect(text).toBe(copy);
  });
});

describe('hasAcceptedExtension', () => {
  it('accepts .mmd and .mermaid case-insensitively', () => {
    expect(hasAcceptedExtension('x.mmd')).toBe(true);
    expect(hasAcceptedExtension('x.mermaid')).toBe(true);
    expect(hasAcceptedExtension('X.MMD')).toBe(true);
    expect(hasAcceptedExtension('X.Mermaid')).toBe(true);
  });

  it('rejects other extensions', () => {
    expect(hasAcceptedExtension('x.md')).toBe(false);
    expect(hasAcceptedExtension('x.txt')).toBe(false);
    expect(hasAcceptedExtension('mmd')).toBe(false);
  });
});
