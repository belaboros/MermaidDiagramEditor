import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { withLayout, readLayout } from '../src/layout';

const basic = readFileSync('tests/fixtures/basic.mmd', 'utf8');
const B = '%% mde-layout begin v1';
const E = '%% mde-layout end';

describe('withLayout / readLayout', () => {
  it('round-trips positions on the basic fixture', () => {
    const out = withLayout(basic, { A: { x: 10.5, y: -3 }, B: { x: 0, y: 40 } });
    expect(out.startsWith(basic)).toBe(true);
    expect(out).toContain(`\n${B}\n%% A 10.5 -3\n%% B 0 40\n${E}\n`);
    expect(readLayout(out)).toEqual(new Map([['A', { x: 10.5, y: -3 }], ['B', { x: 0, y: 40 }]]));
  });

  it('gives identical output when saving twice', () => {
    const p = { A: { x: 1, y: 2 } };
    const once = withLayout(basic, p);
    expect(withLayout(once, p)).toBe(once);
  });

  it('replaces the old block with the new positions', () => {
    const once = withLayout(basic, { A: { x: 1, y: 2 } });
    const twice = withLayout(once, { A: { x: 5, y: 6 } });
    expect(twice).toBe(withLayout(basic, { A: { x: 5, y: 6 } }));
  });

  it('uses LF when the file has no line break', () => {
    expect(withLayout('flowchart LR', { A: { x: 1, y: 2 } })).toBe(`flowchart LR\n${B}\n%% A 1 2\n${E}\n`);
  });

  it('takes CRLF from the first line break', () => {
    const out = withLayout('flowchart LR\r\n  A --> B\r\n', { A: { x: 1, y: 2 } });
    expect(out).toBe(`flowchart LR\r\n  A --> B\r\n\r\n${B}\r\n%% A 1 2\r\n${E}\r\n`);
  });

  it('recovers original bytes for CRLF text without final break', () => {
    const orig = 'flowchart LR\r\n  A --> B';
    const out = withLayout(orig, { A: { x: 1, y: 2 } });
    expect(out.endsWith(`\r\n${E}\r\n`)).toBe(true);
    expect(out.slice(0, out.indexOf(`\r\n${B}`))).toBe(orig);
    expect(withLayout(out, {}).startsWith(orig + '\r\n' + B)).toBe(true);
  });

  it('removes the block without final line break so cutting at block start gives the original', () => {
    const orig = 'flowchart LR\n  A --> B';
    const out = withLayout(orig, { A: { x: 1, y: 2 } });
    expect(out.slice(0, out.indexOf(`\n${B}`))).toBe(orig);
    expect(withLayout(out, { A: { x: 1, y: 2 } })).toBe(out);
  });

  it('handles ids with spaces and digits', () => {
    const p = { 'a b 1': { x: 1.5, y: 2 }, 'x 3 4': { x: -7, y: 0.5 } };
    expect(readLayout(withLayout(basic, p))).toEqual(new Map(Object.entries(p)));
  });

  it('rounds to one decimal', () => {
    const out = withLayout('g', { A: { x: 1.26, y: -2.04 } });
    expect(out).toContain('%% A 1.3 -2\n');
  });

  it('does not write negative zero', () => {
    expect(withLayout('g', { A: { x: -0.01, y: 0 } })).toContain('%% A 0 0\n');
  });

  it('returns __proto__ as a Map key', () => {
    const p = JSON.parse('{"__proto__":{"x":1,"y":2},"toString":{"x":3,"y":4}}');
    const m = readLayout(withLayout('g', p));
    expect(m.get('__proto__')).toEqual({ x: 1, y: 2 });
    expect(m.get('toString')).toEqual({ x: 3, y: 4 });
    expect(Object.getPrototypeOf(m.get('__proto__'))).toBe(Object.prototype);
  });

  it('accepts trailing spaces on marker lines and entries', () => {
    const t = `g\n${B}  \n%% A 1 2 \n${E}   \n`;
    expect(readLayout(t)).toEqual(new Map([['A', { x: 1, y: 2 }]]));
  });

  it('accepts a block that ends the file without final break', () => {
    expect(readLayout(`g\n${B}\n%% A 1 2\n${E}`).get('A')).toEqual({ x: 1, y: 2 });
  });

  it('reads an empty block as an empty Map', () => {
    expect(readLayout(`g\n${B}\n${E}\n`).size).toBe(0);
  });
});

describe('text that is not the editor block (AC9)', () => {
  const cases: Record<string, string> = {
    'unterminated begin': `g\n${B}\n%% A 1 2\n`,
    'stray end': `g\n${E}\n`,
    'non-entry line': `g\n${B}\n%% A 1 2\nhello\n${E}\n`,
    'NaN': `g\n${B}\n%% A NaN 2\n${E}\n`,
    'Infinity': `g\n${B}\n%% A Infinity 2\n${E}\n`,
    '1e5': `g\n${B}\n%% A 1e5 2\n${E}\n`,
    'text after end': `g\n${B}\n%% A 1 2\n${E}\nmore\n`,
    'two final breaks': `g\n${B}\n%% A 1 2\n${E}\n\n`,
    'no leading break': `${B}\n%% A 1 2\n${E}\n`,
  };
  for (const [name, text] of Object.entries(cases)) {
    it(`${name}: not read, kept byte-for-byte`, () => {
      expect(readLayout(text).size).toBe(0);
      const out = withLayout(text, { Z: { x: 1, y: 2 } });
      expect(out.startsWith(text)).toBe(true);
      expect(out.endsWith(`\n${B}\n%% Z 1 2\n${E}\n`)).toBe(true);
    });
  }

  it('never throws on odd input', () => {
    for (const t of ['', '\n', '\r\n', '%%', E, B, `${B}\n${E}`, '\u0000', `%% \n`]) {
      expect(() => readLayout(t)).not.toThrow();
    }
  });
});
