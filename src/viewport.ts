import type { Point } from './geometry';

/** screen = diagram * scale + (tx, ty) */
export type View = { scale: number; tx: number; ty: number };
export type Bounds = { x: number; y: number; width: number; height: number };
export type WindowSize = { width: number; height: number };

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
/** `fit` uses this fraction of the window, leaving a 5% margin around the diagram. */
export const FIT_MARGIN = 0.95;

/** Lowest allowed scale: 10%, or the fit scale when that is smaller (very large diagrams). */
export function minScaleFor(fitScale: number): number {
  return Math.min(MIN_ZOOM, fitScale);
}

export function toDiagram(v: View, screen: Point): Point {
  return { x: (screen.x - v.tx) / v.scale, y: (screen.y - v.ty) / v.scale };
}

export function toScreen(v: View, diagram: Point): Point {
  return { x: diagram.x * v.scale + v.tx, y: diagram.y * v.scale + v.ty };
}

export function pan(v: View, dx: number, dy: number): View {
  return { scale: v.scale, tx: v.tx + dx, ty: v.ty + dy };
}

export function zoomAt(v: View, factor: number, pointer: Point, minScale: number): View {
  const scale = Math.min(MAX_ZOOM, Math.max(minScale, v.scale * factor));
  const d = toDiagram(v, pointer);
  return { scale, tx: pointer.x - d.x * scale, ty: pointer.y - d.y * scale };
}

export function fit(bounds: Bounds, win: WindowSize): View {
  let scale = 1;
  if (bounds.width > 0 && bounds.height > 0) {
    scale = Math.min(win.width / bounds.width, win.height / bounds.height) * FIT_MARGIN;
  } else if (bounds.width > 0) {
    scale = (win.width / bounds.width) * FIT_MARGIN;
  } else if (bounds.height > 0) {
    scale = (win.height / bounds.height) * FIT_MARGIN;
  }
  scale = Math.min(MAX_ZOOM, scale);
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  return { scale, tx: win.width / 2 - cx * scale, ty: win.height / 2 - cy * scale };
}
