import { describe, it, expect } from 'vitest';
import { borderPoint, edgeCurve, fanOffsets, translatePath, type Shape } from '../src/geometry';

const rect = (cx: number, cy: number, w = 20, h = 10): Shape => ({ kind: 'rect', cx, cy, w, h });

/** Parse "M x,y C a,b c,d e,f" into 4 points. */
function pts(d: string): { x: number; y: number }[] {
  const n = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  expect(n).toHaveLength(8);
  return [0, 2, 4, 6].map((i) => ({ x: n[i], y: n[i + 1] }));
}

describe('borderPoint', () => {
  const s = rect(0, 0);
  it('hits the right side', () => expect(borderPoint(s, { x: 100, y: 0 })).toEqual({ x: 10, y: 0 }));
  it('hits the left side', () => expect(borderPoint(s, { x: -100, y: 0 })).toEqual({ x: -10, y: 0 }));
  it('hits the bottom side', () => expect(borderPoint(s, { x: 0, y: 100 })).toEqual({ x: 0, y: 5 }));
  it('hits the top side', () => expect(borderPoint(s, { x: 0, y: -100 })).toEqual({ x: 0, y: -5 }));
  it('hits the corner on a diagonal through it', () =>
    expect(borderPoint(s, { x: 20, y: 10 })).toEqual({ x: 10, y: 5 }));
  it('returns the centre when towards equals the centre', () =>
    expect(borderPoint(rect(3, 4), { x: 3, y: 4 })).toEqual({ x: 3, y: 4 }));
});

describe('edgeCurve', () => {
  it('LR: tangents are horizontal', () => {
    const [p0, c1, c2, p3] = pts(edgeCurve(rect(0, 0), rect(100, 0), 'LR', 0).d);
    expect(c1.y).toBe(p0.y);
    expect(c2.y).toBe(p3.y);
    expect(c1.x).toBeGreaterThan(p0.x);
    expect(c2.x).toBeLessThan(p3.x);
  });
  it('TB: tangents are vertical', () => {
    const [p0, c1, c2, p3] = pts(edgeCurve(rect(0, 0), rect(0, 100), 'TB', 0).d);
    expect(c1.x).toBe(p0.x);
    expect(c2.x).toBe(p3.x);
    expect(c1.y).toBeGreaterThan(p0.y);
    expect(c2.y).toBeLessThan(p3.y);
  });
  it('flips tangent sign when dst is behind src', () => {
    const [p0, c1] = pts(edgeCurve(rect(100, 0), rect(0, 0), 'LR', 0).d);
    expect(c1.x).toBeLessThan(p0.x);
  });
  it('endpoints sit on the borders and fan shifts controls perpendicular only', () => {
    const [p0, c1, c2, p3] = pts(edgeCurve(rect(0, 0), rect(100, 0), 'LR', 6).d);
    expect(p0).toEqual({ x: 10, y: 0 });
    expect(p3).toEqual({ x: 90, y: 0 });
    expect(c1.y).toBe(6);
    expect(c2.y).toBe(6);
  });
  it('RL: tangents are horizontal and point along the flow', () => {
    const [p0, c1, c2, p3] = pts(edgeCurve(rect(100, 0), rect(0, 0), 'RL', 0).d);
    expect(c1.y).toBe(p0.y);
    expect(c2.y).toBe(p3.y);
    expect(c1.x).toBeLessThan(p0.x);
    expect(c2.x).toBeGreaterThan(p3.x);
  });
  it('BT: tangents are vertical and point along the flow', () => {
    const [p0, c1, c2, p3] = pts(edgeCurve(rect(0, 100), rect(0, 0), 'BT', 0).d);
    expect(c1.x).toBe(p0.x);
    expect(c2.x).toBe(p3.x);
    expect(c1.y).toBeLessThan(p0.y);
    expect(c2.y).toBeGreaterThan(p3.y);
  });
  it('uses the direction nominal sign when the flow-axis delta is 0', () => {
    // Nodes aligned on the cross axis: LR/TB push forward (+), RL/BT push backward (-).
    const lr = pts(edgeCurve(rect(0, 0), rect(0, 100), 'LR', 0).d);
    const rl = pts(edgeCurve(rect(0, 0), rect(0, 100), 'RL', 0).d);
    expect(lr[1].x).toBeGreaterThan(lr[0].x);
    expect(rl[1].x).toBeLessThan(rl[0].x);
    const tb = pts(edgeCurve(rect(0, 0), rect(100, 0), 'TB', 0).d);
    const bt = pts(edgeCurve(rect(0, 0), rect(100, 0), 'BT', 0).d);
    expect(tb[1].y).toBeGreaterThan(tb[0].y);
    expect(bt[1].y).toBeLessThan(bt[0].y);
  });
  it('fans parallel edges apart perpendicular to the chord, even on the cross axis', () => {
    // LR diagram, A dragged directly above B: the chord is vertical.
    for (const dir of ['LR', 'TB'] as const) {
      const a = edgeCurve(rect(0, 0), rect(0, 100), dir, -6).mid;
      const b = edgeCurve(rect(0, 0), rect(0, 100), dir, 6).mid;
      expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(9 - 1e-6);
      expect(Math.abs(a.y - b.y)).toBeLessThan(1e-6);
    }
  });
  it('separates A->B and B->A when the reversed edge gets the negated offset', () => {
    // view.ts negates the offset of an edge against the sorted pair order.
    const ab = edgeCurve(rect(0, 0), rect(100, 0), 'LR', -6).mid;
    const ba = edgeCurve(rect(100, 0), rect(0, 0), 'LR', -6).mid;
    expect(Math.abs(ab.y - ba.y)).toBeGreaterThanOrEqual(9 - 1e-6);
  });
  it('keeps a fan offset for coincident borders', () => {
    const { d } = edgeCurve(rect(0, 0), rect(0, 0), 'LR', 6);
    expect(d).not.toContain('NaN');
  });
  it('mid is the curve at t = 0.5', () => {
    const { d, mid } = edgeCurve(rect(0, 0), rect(100, 40), 'LR', 6);
    const [p0, c1, c2, p3] = pts(d);
    expect(mid.x).toBeCloseTo((p0.x + 3 * c1.x + 3 * c2.x + p3.x) / 8, 1);
    expect(mid.y).toBeCloseTo((p0.y + 3 * c1.y + 3 * c2.y + p3.y) / 8, 1);
  });
});

describe('fanOffsets', () => {
  it('is symmetric around 0', () => {
    expect(fanOffsets(1)).toEqual([0]);
    expect(fanOffsets(2)).toEqual([-6, 6]);
    expect(fanOffsets(3)).toEqual([-12, 0, 12]);
    expect(fanOffsets(2, 10)).toEqual([-5, 5]);
  });
});

describe('translatePath', () => {
  it('shifts every coordinate of absolute commands', () => {
    expect(translatePath('M10,20L30,40C1,2 3,4 5,6Z', 1, 2)).toBe('M11,22L31,42C2,4 4,6 6,8Z');
  });
  it('handles negatives, exponents, H/V and arcs', () => {
    expect(translatePath('M-1-2H5V6A3,3 0 0 1 7,8', 10, 100)).toBe('M9,98H15V106A3,3 0 0 1 17,108');
    expect(translatePath('M1e1,2', 1, 1)).toBe('M11,3');
  });
  it('shifts a leading m but leaves later relative deltas', () => {
    expect(translatePath('m1,2l3,4', 10, 10)).toBe('m11,12l3,4');
  });
});
