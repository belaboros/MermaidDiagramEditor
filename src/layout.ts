import type { Point, Positions } from './positions';

const BEGIN = '%% mde-layout begin v1';
const END = '%% mde-layout end';
const NUM = '-?[0-9]+(?:\\.[0-9]+)?';
const ENTRY = new RegExp(`^%% (.+) (${NUM}) (${NUM})$`);

interface Block {
  /** Index of the block's leading line break; cutting the text here removes the block. */
  start: number;
  entries: [string, Point][];
}

function trimEnd(s: string): string {
  return s.replace(/ +$/, '');
}

/** The editor's block, only if it ends the text; anything else is ordinary text. */
function scanBlock(text: string): Block | null {
  let end = text.length;
  if (text.endsWith('\n')) end -= text.endsWith('\r\n') ? 2 : 1;

  const entries: [string, Point][] = [];
  let seenEnd = false;
  while (true) {
    const nl = text.lastIndexOf('\n', end - 1);
    const lineStart = end === 0 ? 0 : nl + 1;
    const line = trimEnd(text.slice(lineStart, end));

    if (!seenEnd) {
      if (line !== END) return null;
      seenEnd = true;
    } else if (line === BEGIN) {
      if (lineStart === 0) return null;
      const start = lineStart >= 2 && text[lineStart - 2] === '\r' ? lineStart - 2 : lineStart - 1;
      return { start, entries: entries.reverse() };
    } else {
      const m = ENTRY.exec(line);
      if (!m) return null;
      entries.push([m[1], { x: Number(m[2]), y: Number(m[3]) }]);
    }

    if (lineStart === 0) return null;
    // step to the end of the previous line, dropping its CR when the break was CRLF
    end = lineStart - 1;
    if (end > 0 && text[end - 1] === '\r') end -= 1;
  }
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return String(Math.round(n * 10) / 10 + 0);
}

/** Text with the editor's trailing block replaced by one holding `positions`. */
export function withLayout(text: string, positions: Positions): string {
  const block = scanBlock(text);
  const base = block ? text.slice(0, block.start) : text;
  const first = text.indexOf('\n');
  const eol = first > 0 && text[first - 1] === '\r' ? '\r\n' : '\n';
  const lines = [BEGIN];
  for (const [id, p] of Object.entries(positions)) {
    if (id === '' || /[\r\n]/.test(id)) continue;
    lines.push(`%% ${id} ${fmt(p.x)} ${fmt(p.y)}`);
  }
  lines.push(END);
  return base + eol + lines.join(eol) + eol;
}

/** Stored positions of the editor's block; empty when there is none. Never throws. */
export function readLayout(text: string): Map<string, Point> {
  const out = new Map<string, Point>();
  try {
    for (const [id, p] of scanBlock(text)?.entries ?? []) out.set(id, p);
  } catch {
    out.clear();
  }
  return out;
}
