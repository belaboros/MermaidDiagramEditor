import { describe, it, expect } from 'vitest';
import { seedPositions } from '../src/positions';

describe('seedPositions', () => {
  it('keys every id with its centre', () => {
    const p = seedPositions(['A', 'B', 'C'], (id) => ({ x: id.charCodeAt(0), y: 2 }));
    expect(Object.keys(p).sort()).toEqual(['A', 'B', 'C']);
    expect(p.B).toEqual({ x: 66, y: 2 });
  });

  it('round-trips through JSON.stringify', () => {
    const p = seedPositions(['A', 'node-2'], (id) => (id === 'A' ? { x: 1.5, y: -3 } : { x: 0, y: 40.25 }));
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });

  it('copies the centre instead of keeping the returned object', () => {
    const shared = { x: 1, y: 1 };
    const p = seedPositions(['A', 'B'], () => shared);
    p.A.x = 9;
    expect(p.B.x).toBe(1);
  });
});
