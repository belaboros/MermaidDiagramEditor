export type { Point } from './geometry';
import type { Point } from './geometry';

/** Centre of every node in diagram units (root user space), keyed by Mermaid source id. */
export type Positions = Record<string, Point>;

export interface OpenedDiagram {
  name: string;
  text: string;
  /** The text as last read from or written to disk (BOM-less). */
  onDisk: string;
  bom: boolean;
  utf8: boolean;
  handle?: FileSystemFileHandle;
  positions: Positions;
}

/** One plain `{x, y}` per id, taken from `centreOf`; JSON-serialisable. */
export function seedPositions(ids: string[], centreOf: (id: string) => Point): Positions {
  const out: Positions = {};
  for (const id of ids) {
    const c = centreOf(id);
    out[id] = { x: c.x, y: c.y };
  }
  return out;
}
