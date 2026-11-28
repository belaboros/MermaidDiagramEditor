// Spike: pins down how the pinned Mermaid version's rendered SVG and flow db line up,
// using the constants and helpers in src/mermaidSelectors.ts.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const basic = readFileSync(new URL('../tests/fixtures/basic.mmd', import.meta.url), 'utf8');

test('maps every model node and edge of basic.mmd to exactly one SVG element', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__mde !== undefined);

  const r = await page.evaluate(async (text) => {
    const { mermaid, selectors: s } = window.__mde;
    const db = await s.getFlowDb(mermaid, text);
    const vertexIds: string[] = db ? s.getVertexIds(db) : [];
    const edges: { start: string; end: string; label: string }[] = db ? s.getEdgeSummaries(db) : [];
    const edgeIds: string[] = db ? s.getEdgeIds(db) : [];

    const renderId = 'mde-spike';
    const { svg } = await mermaid.render(renderId, text);
    const host = document.createElement('div');
    host.innerHTML = svg; // spike only: Mermaid's own sanitized output, not file text
    document.body.appendChild(host);

    const nodeEls = s.NODE_SELECTOR ? [...host.querySelectorAll(s.NODE_SELECTOR)] : [];
    const nodes = vertexIds.map((id) => {
      const els = nodeEls.filter((el) => s.sourceIdFromNodeDomId(el.id, renderId) === id);
      const box = els[0] ? (els[0] as SVGGraphicsElement).getBBox() : null;
      return { id, count: els.length, w: box?.width ?? 0, h: box?.height ?? 0 };
    });

    const pathEls = s.EDGE_PATH_SELECTOR ? [...host.querySelectorAll(s.EDGE_PATH_SELECTOR)] : [];
    const pathIdx = pathEls.map((el) => s.edgeIndexFromPath(el, edgeIds));
    const labelEls = s.EDGE_LABEL_SELECTOR ? [...host.querySelectorAll(s.EDGE_LABEL_SELECTOR)] : [];
    const labels = labelEls.map((el) => ({ idx: s.edgeIndexFromLabel(el, edgeIds), text: el.textContent ?? '' }));
    host.remove();
    return { vertexIds, edges, nodes, pathIdx, labels };
  }, basic);

  expect(r.vertexIds.sort()).toEqual(['A', 'B', 'C', 'D']);
  expect(r.edges).toHaveLength(6);

  for (const n of r.nodes) {
    expect(n.count, `node ${n.id}`).toBe(1);
    expect(n.w, `node ${n.id} width`).toBeGreaterThan(0);
    expect(n.h, `node ${n.id} height`).toBeGreaterThan(0);
  }

  // One path per model edge, each mapped to a distinct edge index.
  expect([...r.pathIdx].sort()).toEqual([0, 1, 2, 3, 4, 5]);

  // Mermaid emits one label element per edge (empty for unlabelled edges); each maps to a
  // distinct edge index, and each labelled edge's element carries its text.
  expect(r.labels.map((l) => l.idx).sort()).toEqual([0, 1, 2, 3, 4, 5]);
  const labelled = r.edges.flatMap((e, i) => (e.label ? [i] : []));
  expect(labelled).toEqual([0]);
  for (const i of labelled) {
    expect(r.labels.filter((l) => l.idx === i).map((l) => l.text.trim())).toEqual([r.edges[i].label]);
  }
});

test('records render-error, render-id and shape facts noted in mermaidSelectors.ts', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__mde !== undefined);
  const r = await page.evaluate(async () => {
    const { mermaid, selectors: s } = window.__mde;
    const bad = 'flowchart LR\n  A --> ';
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true });
    const suppressedThrew = await mermaid.render('mde-e1', bad).then(() => false, () => true);
    const suppressedLeftover = document.getElementById('dmde-e1') !== null;
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
    const plainThrew = await mermaid.render('mde-e2', bad).then(() => false, () => true);
    const plainLeftover = document.getElementById('dmde-e2') !== null;
    document.getElementById('dmde-e2')?.remove();

    const stale = document.createElement('div');
    stale.id = 'mde-s1';
    document.body.appendChild(stale);
    await mermaid.render('mde-s1', 'flowchart LR\n  A --> B');
    const staleRemoved = !stale.isConnected;
    const tempRemoved = document.getElementById('dmde-s1') === null;

    const db = await s.getFlowDb(mermaid, 'flowchart LR\n  A@{ shape: rect }');
    return { suppressedThrew, suppressedLeftover, plainThrew, plainLeftover, staleRemoved, tempRemoved, type: db.getVertices().get('A')?.type };
  });
  expect(r).toEqual({
    suppressedThrew: true,
    suppressedLeftover: false,
    plainThrew: true,
    plainLeftover: true,
    staleRemoved: true,
    tempRemoved: true,
    type: 'rect',
  });
});
