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
