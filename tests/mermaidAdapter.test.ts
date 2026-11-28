// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripHeaders } from '../src/headers';
import { parseModel } from '../src/mermaidAdapter';
import type { DiagramModel } from '../src/model';

const fx = (name: string) => readFileSync(join(process.cwd(), 'tests', 'fixtures', name), 'utf8');

async function model(name: string): Promise<DiagramModel> {
  const r = await parseModel(stripHeaders(fx(name)));
  if (!r.ok) throw new Error(`expected ok: ${r.error}`);
  return r.model;
}

describe('parseModel basic.mmd', () => {
  it('returns direction, nodes and edges in source order', async () => {
    const m = await model('basic.mmd');
    expect(m.type).toBe('flowchart');
    expect(m.direction).toBe('LR');
    expect(m.nodes.map((n) => n.id)).toEqual(['A', 'C', 'B', 'D']);
    expect(m.nodes.map((n) => n.label)).toEqual(['Alpha', 'Gamma', 'Beta', 'Delta']);
    expect(m.nodes.every((n) => n.shape === 'rect')).toBe(true);
    expect(m.edges.map((e) => [e.index, e.from, e.to])).toEqual([
      [0, 'A', 'C'], [1, 'B', 'C'], [2, 'C', 'D'], [3, 'A', 'B'], [4, 'A', 'B'], [5, 'D', 'D'],
    ]);
    expect(m.edges[0].label).toBe('yes');
    expect(m.edges[1].label).toBeUndefined();
    expect(m.edges.every((e) => !e.hasStyleProps)).toBe(true);
    expect(m.flags).toEqual({ subgraphs: false, styling: false, linkStyle: false, clicks: false });
  });
});

describe('parseModel flags and shapes', () => {
  it('flags subgraphs', async () => expect((await model('subgraph.mmd')).flags.subgraphs).toBe(true));
  it('flags style statements', async () => expect((await model('style.mmd')).flags.styling).toBe(true));
  it('flags classDef', async () => expect((await model('classdef.mmd')).flags.styling).toBe(true));
  it('flags ::: shorthand', async () => expect((await model('class-shorthand.mmd')).flags.styling).toBe(true));
  it('flags linkStyle', async () => expect((await model('linkstyle.mmd')).flags.linkStyle).toBe(true));
  it('flags click', async () => {
    const f = (await model('click.mmd')).flags;
    expect(f.clicks).toBe(true);
    expect(f.styling).toBe(false);
  });
  for (const name of ['click-callback.mmd', 'click-tooltip.mmd']) {
    it(`flags a callback click without a URL (${name})`, async () => {
      const m = await model(name);
      expect(m.flags.clicks).toBe(true);
      expect(m.flags.styling).toBe(false);
    });
  }
  for (const name of ['linkstyle-default.mmd', 'linkstyle-default-interpolate.mmd']) {
    it(`flags linkStyle default (${name})`, async () => {
      expect((await model(name)).flags.linkStyle).toBe(true);
    });
  }
  it('keeps RL and BT directions', async () => {
    expect((await model('direction-rl.mmd')).direction).toBe('RL');
    expect((await model('direction-bt.mmd')).direction).toBe('BT');
  });
  it('marks edge properties', async () => {
    const m = await model('edge-anim.mmd');
    expect(m.edges.map((e) => e.hasStyleProps)).toEqual([true]);
  });
  it('keeps raw non-rect shapes', async () => {
    expect((await model('rounded.mmd')).nodes.map((n) => n.shape)).toEqual(['round', 'rect']);
    expect((await model('rhombus.mmd')).nodes.map((n) => n.shape)).toEqual(['diamond', 'rect']);
  });
  it('reports the Mermaid type for non-flowcharts', async () => {
    const m = await model('sequence.mmd');
    expect(m.type).toBe('sequence');
    expect(m.nodes).toEqual([]);
    expect(m.direction).toBe('TB');
  });
  it('accepts headers once stripped', async () => {
    expect((await model('init-directive.mmd')).nodes).toHaveLength(2);
    expect((await model('frontmatter.mmd')).nodes).toHaveLength(2);
  });
});

describe('parseModel failures', () => {
  it('returns ok:false with a message for invalid text', async () => {
    const r = await parseModel(fx('invalid.mmd'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
  });
  it('returns ok:false for markup text without throwing', async () => {
    const r = await parseModel(fx('markup.mmd'));
    expect(r.ok).toBe(false);
  });
});
