import { describe, it, expect } from 'vitest';
import { fit, zoomAt, pan, toDiagram, toScreen, minScaleFor, MIN_ZOOM, MAX_ZOOM, type View } from '../src/viewport';

const v0: View = { scale: 1, tx: 30, ty: -20 };
const p = { x: 200, y: 150 };

describe('zoomAt', () => {
  it('keeps the diagram point under the pointer fixed', () => {
    const v1 = zoomAt(v0, 2, p, MIN_ZOOM);
    expect(v1.scale).toBe(2);
    const a = toDiagram(v0, p);
    const b = toDiagram(v1, p);
    expect(b.x).toBeCloseTo(a.x);
    expect(b.y).toBeCloseTo(a.y);
  });

  it('clamps at MAX_ZOOM and keeps the point fixed', () => {
    const v1 = zoomAt({ scale: 3, tx: 0, ty: 0 }, 10, p, MIN_ZOOM);
    expect(v1.scale).toBe(4);
    const a = toDiagram({ scale: 3, tx: 0, ty: 0 }, p);
    const b = toDiagram(v1, p);
    expect(b.x).toBeCloseTo(a.x);
    expect(b.y).toBeCloseTo(a.y);
  });

  it('clamps at 0.1 when the fit scale is larger', () => {
    const v1 = zoomAt({ scale: 0.2, tx: 0, ty: 0 }, 0.01, p, minScaleFor(0.5));
    expect(v1.scale).toBe(0.1);
  });

  it('allows a fit scale of 0.05 as the floor', () => {
    expect(minScaleFor(0.05)).toBe(0.05);
    const v1 = zoomAt({ scale: 0.05, tx: 0, ty: 0 }, 0.5, p, minScaleFor(0.05));
    expect(v1.scale).toBe(0.05);
    const v2 = zoomAt({ scale: 0.2, tx: 0, ty: 0 }, 0.01, p, minScaleFor(0.05));
    expect(v2.scale).toBe(0.05);
  });

  it('does not mutate its input', () => {
    const v: View = { scale: 1, tx: 1, ty: 2 };
    zoomAt(v, 2, p, MIN_ZOOM);
    expect(v).toEqual({ scale: 1, tx: 1, ty: 2 });
  });
});

describe('pan / toDiagram / toScreen', () => {
  it('pan translates by screen pixels without mutating', () => {
    expect(pan(v0, 5, -7)).toEqual({ scale: 1, tx: 35, ty: -27 });
    expect(v0).toEqual({ scale: 1, tx: 30, ty: -20 });
  });

  it('toDiagram inverts toScreen', () => {
    const v: View = { scale: 2, tx: 10, ty: 20 };
    expect(toDiagram(v, { x: 50, y: 60 })).toEqual({ x: 20, y: 20 });
    expect(toScreen(v, { x: 20, y: 20 })).toEqual({ x: 50, y: 60 });
  });
});

describe('fit', () => {
  it('centres the bounds in the window', () => {
    const bounds = { x: 100, y: 50, width: 200, height: 100 };
    const win = { width: 800, height: 600 };
    const v = fit(bounds, win);
    const c = toScreen(v, { x: 200, y: 100 });
    expect(c.x).toBeCloseTo(400);
    expect(c.y).toBeCloseTo(300);
    expect(v.scale).toBeLessThanOrEqual(MAX_ZOOM);
  });

  it('leaves a margin so the bounds are smaller than the window', () => {
    const v = fit({ x: 0, y: 0, width: 1000, height: 100 }, { width: 800, height: 600 });
    expect(v.scale).toBeCloseTo((800 / 1000) * FIT_MARGIN_FOR_TEST);
  });

  it('allows a fit scale below 0.1', () => {
    const v = fit({ x: 0, y: 0, width: 40000, height: 10 }, { width: 800, height: 600 });
    expect(v.scale).toBeLessThan(0.1);
    expect(v.scale).toBeGreaterThan(0);
  });

  it('does not blow a tiny diagram up past MAX_ZOOM', () => {
    const v = fit({ x: 0, y: 0, width: 1, height: 1 }, { width: 800, height: 600 });
    expect(v.scale).toBe(MAX_ZOOM);
  });

  it('zero-size bounds give scale 1, centred', () => {
    const v = fit({ x: 10, y: 20, width: 0, height: 0 }, { width: 800, height: 600 });
    expect(v.scale).toBe(1);
    const c = toScreen(v, { x: 10, y: 20 });
    expect(c).toEqual({ x: 400, y: 300 });
  });
});

const FIT_MARGIN_FOR_TEST = 0.95;
