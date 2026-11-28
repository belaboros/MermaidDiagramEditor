import type { Direction } from './model';

export type Point = { x: number; y: number };
export type Shape = { kind: 'rect'; cx: number; cy: number; w: number; h: number };

/** Where the ray from the shape's centre towards `towards` leaves the shape's border. */
export function borderPoint(shape: Shape, towards: Point): Point {
  switch (shape.kind) {
    case 'rect': {
      const dx = towards.x - shape.cx;
      const dy = towards.y - shape.cy;
      if (dx === 0 && dy === 0) return { x: shape.cx, y: shape.cy };
      const hw = shape.w / 2;
      const hh = shape.h / 2;
      const s = Math.min(dx === 0 ? Infinity : hw / Math.abs(dx), dy === 0 ? Infinity : hh / Math.abs(dy));
      return { x: shape.cx + dx * s, y: shape.cy + dy * s };
    }
    default: {
      const unreachable: never = shape.kind;
      throw new Error(`Unknown shape kind: ${String(unreachable)}`);
    }
  }
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Cubic Bézier between the two borders; `mid` is the curve at t = 0.5. `fanOffset` shifts both
 * control points along the unit normal (-dy, dx) of the p0->p3 chord, so parallel edges stay apart
 * whatever the nodes' relative position; callers negate it for edges running the other way.
 */
export function edgeCurve(
  src: Shape,
  dst: Shape,
  dir: Direction,
  fanOffset: number,
): { d: string; mid: Point } {
  const p0 = borderPoint(src, { x: dst.cx, y: dst.cy });
  const p3 = borderPoint(dst, { x: src.cx, y: src.cy });
  const horizontal = dir === 'LR' || dir === 'RL';
  const delta = horizontal ? p3.x - p0.x : p3.y - p0.y;
  const nominal = dir === 'LR' || dir === 'TB' ? 1 : -1;
  const sign = delta > 0 ? 1 : delta < 0 ? -1 : nominal;
  const len = Math.hypot(p3.x - p0.x, p3.y - p0.y);
  const off = len / 2;
  // Unit normal of the chord; coincident borders fall back to the layout's cross axis.
  const n = len > 0 ? { x: -(p3.y - p0.y) / len, y: (p3.x - p0.x) / len } : horizontal ? { x: 0, y: 1 } : { x: 1, y: 0 };
  const fx = n.x * fanOffset;
  const fy = n.y * fanOffset;

  const c1 = horizontal
    ? { x: p0.x + sign * off + fx, y: p0.y + fy }
    : { x: p0.x + fx, y: p0.y + sign * off + fy };
  const c2 = horizontal
    ? { x: p3.x - sign * off + fx, y: p3.y + fy }
    : { x: p3.x + fx, y: p3.y - sign * off + fy };

  const f = (p: Point) => `${r2(p.x)},${r2(p.y)}`;
  return {
    d: `M ${f(p0)} C ${f(c1)} ${f(c2)} ${f(p3)}`,
    mid: {
      x: (p0.x + 3 * c1.x + 3 * c2.x + p3.x) / 8,
      y: (p0.y + 3 * c1.y + 3 * c2.y + p3.y) / 8,
    },
  };
}

/** `count` offsets spaced by `spacing`, symmetric around 0. */
export function fanOffsets(count: number, spacing = 12): number[] {
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * spacing);
}

// Per command: argument kinds of one group. x/y are shifted, n is copied.
const ARGS: Record<string, string> = {
  M: 'xy', L: 'xy', T: 'xy', C: 'xyxyxy', S: 'xyxy', Q: 'xyxy', H: 'x', V: 'y', A: 'nnnnnxy', Z: '',
};

/** Shift every absolute coordinate of an SVG path; relative commands stay as they are. */
export function translatePath(d: string, dx: number, dy: number): string {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const num = (n: number) => String(r2(n));
  let out = '';
  let i = 0;
  let first = true;
  while (i < tokens.length) {
    const cmd = tokens[i++];
    const kinds = ARGS[cmd.toUpperCase()];
    if (kinds === undefined) throw new Error(`Unsupported path command: ${cmd}`);
    out += cmd;
    const absolute = cmd === cmd.toUpperCase();
    // A leading `m` has an absolute first pair.
    let shiftFirstPair = first && cmd === 'm';
    first = false;
    if (kinds === '') continue;
    let group = 0;
    while (i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i])) {
      const parts: string[] = [];
      for (let k = 0; k < kinds.length; k++) {
        const v = Number(tokens[i++]);
        const kind = kinds[k];
        const shift = absolute || (shiftFirstPair && k < 2);
        parts.push(num(kind === 'x' && shift ? v + dx : kind === 'y' && shift ? v + dy : v));
      }
      shiftFirstPair = false;
      // pair up x,y with commas; other args space-separated
      const text: string[] = [];
      for (let k = 0; k < parts.length; k++) {
        const paired = (kinds[k] === 'x' && kinds[k + 1] === 'y') || (cmd.toUpperCase() === 'A' && k === 0);
        if (paired) {
          text.push(`${parts[k]},${parts[k + 1]}`);
          k++;
          continue;
        }
        text.push(parts[k]);
      }
      out += (group++ > 0 ? ' ' : '') + text.join(' ');
    }
  }
  return out;
}
