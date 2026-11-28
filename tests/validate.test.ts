import { describe, expect, it } from 'vitest';
import { FLOWCHART_TYPE, PLAIN_RECT_SHAPE, type DiagramModel } from '../src/model';
import { extensionRefusal, parseRefusal, renderRefusal, validate } from '../src/validate';

const flags = { subgraphs: false, styling: false, linkStyle: false, clicks: false };

const valid: DiagramModel = {
  type: FLOWCHART_TYPE,
  direction: 'TB',
  nodes: [
    { id: 'A', label: 'A', shape: PLAIN_RECT_SHAPE },
    { id: 'B', label: 'B', shape: PLAIN_RECT_SHAPE },
  ],
  edges: [{ index: 0, from: 'A', to: 'B', hasStyleProps: false }],
  flags,
};

describe('validate', () => {
  it('accepts a plain-rectangle flowchart', () => {
    expect(validate(valid)).toBeNull();
  });

  it('refuses a non-flowchart diagram', () => {
    const r = validate({ ...valid, type: 'sequence' });
    expect(r?.reason).toBe('not-flowchart');
    expect(r?.message).toContain('sequence');
  });

  it('refuses subgraphs', () => {
    const r = validate({ ...valid, flags: { ...flags, subgraphs: true } });
    expect(r?.reason).toBe('subgraph');
    expect(r?.message.toLowerCase()).toContain('subgraph');
  });

  it('refuses styling', () => {
    const r = validate({ ...valid, flags: { ...flags, styling: true } });
    expect(r?.reason).toBe('styling');
    expect(r?.message.toLowerCase()).toContain('styling');
  });

  it('refuses linkStyle flag', () => {
    const r = validate({ ...valid, flags: { ...flags, linkStyle: true } });
    expect(r?.reason).toBe('linkstyle');
    expect(r?.message.toLowerCase()).toContain('linkstyle');
  });

  it('refuses an edge with style properties as linkstyle', () => {
    const r = validate({ ...valid, edges: [{ ...valid.edges[0], hasStyleProps: true }] });
    expect(r?.reason).toBe('linkstyle');
  });

  it('refuses click', () => {
    const r = validate({ ...valid, flags: { ...flags, clicks: true } });
    expect(r?.reason).toBe('click');
    expect(r?.message.toLowerCase()).toContain('click');
  });

  it('refuses a non-rectangle shape, naming node and shape', () => {
    const r = validate({ ...valid, nodes: [valid.nodes[0], { id: 'R', label: 'R', shape: 'round' }] });
    expect(r?.reason).toBe('shape');
    expect(r?.message).toBe('Node "R" has shape "round"; only plain rectangles ([text]) are supported.');
  });

  it('checks in order: not-flowchart, subgraph, styling, linkstyle, click, shape', () => {
    const all = {
      ...valid,
      nodes: [{ id: 'R', label: 'R', shape: 'round' }],
      flags: { subgraphs: true, styling: true, linkStyle: true, clicks: true },
    };
    expect(validate({ ...all, type: 'sequence' })?.reason).toBe('not-flowchart');
    expect(validate(all)?.reason).toBe('subgraph');
    expect(validate({ ...all, flags: { ...all.flags, subgraphs: false } })?.reason).toBe('styling');
    expect(validate({ ...all, flags: { ...all.flags, subgraphs: false, styling: false } })?.reason).toBe('linkstyle');
    expect(validate({ ...all, flags: { ...flags, clicks: true } })?.reason).toBe('click');
  });
});

describe('extensionRefusal', () => {
  it('returns null for accepted extensions', () => {
    expect(extensionRefusal('a.mmd')).toBeNull();
    expect(extensionRefusal('B.MERMAID')).toBeNull();
  });

  it('refuses others, naming the file', () => {
    const r = extensionRefusal('notes.txt');
    expect(r?.reason).toBe('extension');
    expect(r?.message).toContain('notes.txt');
  });
});

describe('parseRefusal', () => {
  it('includes the error text verbatim', () => {
    const err = 'Parse error on line 2: <b>&amp; Expecting "SEMI"</b>';
    const r = parseRefusal(err);
    expect(r.reason).toBe('parse');
    expect(r.message).toContain(err);
  });
});

describe('renderRefusal', () => {
  it('has reason render and a message', () => {
    const r = renderRefusal();
    expect(r.reason).toBe('render');
    expect(r.message).toBe('The diagram could not be displayed.');
  });
});
