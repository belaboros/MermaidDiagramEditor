// T6: renderView + DiagramView.placeNode / attachDrag against the real Mermaid render.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const basic = readFileSync(new URL('../tests/fixtures/basic.mmd', import.meta.url), 'utf8');

// basic.mmd edges: 0 A-->C, 1 B-.->C, 2 C==>D, 3 A-->B, 4 A-->B, 5 D-->D

async function open(page: Page, text: string): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => window.__mde !== undefined);
  await page.evaluate(async (t) => {
    const { parseModel, renderView, DiagramView, stripHeaders } = window.__mde;
    const stripped = stripHeaders(t);
    const parsed = await parseModel(stripped);
    if (!parsed.ok) throw new Error(parsed.error);
    const view = await renderView(stripped, parsed.model);
    const opened = { name: 'basic.mmd', text: t, positions: {} };
    const dv = new DiagramView(view, parsed.model, opened);
    // Like T8: move the svg on screen and drop the off-screen host.
    document.body.prepend(view.svg); // before #app, which fills the window since T8
    view.dispose();
    const centreOf = (id: string) => {
      const el = view.nodeEl(id);
      const m = view.root.getCTM()!.inverse().multiply(el.getCTM()!);
      const b = el.getBBox();
      const c = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2).matrixTransform(m);
      return { x: c.x, y: c.y };
    };
    (window as any).__t = { view, dv, opened, centreOf };
  }, text);
}

test('seeds positions with the rendered centre of every node', async ({ page }) => {
  await open(page, basic);
  const r = await page.evaluate(() => {
    const { opened, centreOf } = (window as any).__t;
    return { positions: JSON.parse(JSON.stringify(opened.positions)), drawn: ['A', 'B', 'C', 'D'].map(centreOf) };
  });
  expect(Object.keys(r.positions).sort()).toEqual(['A', 'B', 'C', 'D']);
  ['A', 'B', 'C', 'D'].forEach((id, i) => {
    expect(r.positions[id].x).toBeCloseTo(r.drawn[i].x, 3);
    expect(r.positions[id].y).toBeCloseTo(r.drawn[i].y, 3);
  });
});

test('placeNode moves the node and redraws only its attached edges in place', async ({ page }) => {
  await open(page, basic);
  const r = await page.evaluate(() => {
    const { view, dv, opened, centreOf } = (window as any).__t;
    const snap = (i: number) => {
      const el = view.edgeEl(i) as SVGPathElement;
      return { el, d: el.getAttribute('d'), marker: el.getAttribute('marker-end'), cls: el.getAttribute('class') };
    };
    const before = [0, 1, 2, 3, 4, 5].map(snap);
    const p = { x: opened.positions.A.x + 37, y: opened.positions.A.y + 91 };
    dv.placeNode('A', p);
    const after = [0, 1, 2, 3, 4, 5].map(snap);
    const label0 = view.labelEl(0) as SVGGElement;
    const lb = label0.getBBox();
    const lm = view.root.getCTM()!.inverse().multiply(label0.getCTM()!);
    const labelCentre = new DOMPoint(lb.x + lb.width / 2, lb.y + lb.height / 2).matrixTransform(lm);
    return {
      p,
      posA: { ...opened.positions.A },
      drawnA: centreOf('A'),
      sameEl: before.map((b, i) => b.el === after[i].el && after[i].el.isConnected),
      dChanged: before.map((b, i) => b.d !== after[i].d),
      markerSame: before.map((b, i) => b.marker === after[i].marker && b.cls === after[i].cls),
      markers: before.map((b) => b.marker),
      d3: after[3].d,
      d4: after[4].d,
      labelCentre: { x: labelCentre.x, y: labelCentre.y },
      d0: after[0].d,
    };
  });
  expect(r.posA).toEqual(r.p);
  expect(r.drawnA.x).toBeCloseTo(r.p.x, 3);
  expect(r.drawnA.y).toBeCloseTo(r.p.y, 3);
  expect(r.sameEl).toEqual([true, true, true, true, true, true]);
  expect(r.dChanged).toEqual([true, false, false, true, true, false]);
  expect(r.markerSame).toEqual([true, true, true, true, true, true]);
  expect(r.markers[0]).toBeTruthy();
  expect(r.d0).toMatch(/^M [-\d.]+,[-\d.]+ C /);
  expect(r.d3).not.toEqual(r.d4); // parallel edges fanned apart
  expect(r.labelCentre.x).toBeGreaterThan(r.p.x); // label followed edge 0 towards C, away from Mermaid's spot
});

test('placeNode moves a self-loop rigidly and throws on an unknown id', async ({ page }) => {
  await open(page, basic);
  const r = await page.evaluate(() => {
    const { view, dv, opened } = (window as any).__t;
    const { translatePath } = (window as any).__mde;
    const orig = view.edgeEl(5).getAttribute('d');
    const c = { ...opened.positions.D };
    dv.placeNode('D', { x: c.x + 10, y: c.y - 20 });
    dv.placeNode('D', { x: c.x + 15, y: c.y + 5 });
    let threw = false;
    try { dv.placeNode('nope', { x: 0, y: 0 }); } catch { threw = true; }
    return { d: view.edgeEl(5).getAttribute('d'), expected: translatePath(orig, 15, 5), threw };
  });
  expect(r.d).toBe(r.expected);
  expect(r.threw).toBe(true);
});

test('pointercancel mid-drag leaves positions equal to the drawn centre', async ({ page }) => {
  await open(page, basic);
  const start = await page.evaluate(() => {
    const { view, dv } = (window as any).__t;
    const root = view.root as SVGGElement;
    dv.attachDrag((e: PointerEvent) => {
      const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(root.getScreenCTM()!.inverse());
      return { x: q.x, y: q.y };
    });
    const b = view.nodeEl('A').getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
  const before = await page.evaluate(() => ({ ...(window as any).__t.opened.positions.A }));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 20, start.y + 10, { steps: 3 });
  await page.mouse.move(start.x + 40, start.y + 30, { steps: 3 });
  const mid = await page.evaluate(() => {
    const { view, opened, centreOf } = (window as any).__t;
    const el = view.nodeEl('A') as SVGGElement;
    el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true }));
    return { pos: { ...opened.positions.A }, drawn: centreOf('A') };
  });
  // After the cancel further moves must not drag the node.
  await page.mouse.move(start.x + 90, start.y + 90, { steps: 3 });
  await page.mouse.up();
  const end = await page.evaluate(() => {
    const { opened, centreOf } = (window as any).__t;
    return { pos: { ...opened.positions.A }, drawn: centreOf('A') };
  });

  expect(mid.pos.x).not.toBeCloseTo(before.x, 0);
  expect(mid.pos.x).toBeCloseTo(mid.drawn.x, 3);
  expect(mid.pos.y).toBeCloseTo(mid.drawn.y, 3);
  expect(end.pos).toEqual(mid.pos);
  expect(end.drawn.x).toBeCloseTo(mid.pos.x, 3);
  expect(end.drawn.y).toBeCloseTo(mid.pos.y, 3);
});

test('renderView throws and leaves nothing behind when the model does not match or the text is bad', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__mde !== undefined);
  const r = await page.evaluate(async (t) => {
    const { parseModel, renderView, stripHeaders } = window.__mde;
    const stripped = stripHeaders(t);
    const parsed = await parseModel(stripped);
    if (!parsed.ok) throw new Error(parsed.error);
    const bodyBefore = document.body.childElementCount;
    const extra = { ...parsed.model, nodes: [...parsed.model.nodes, { id: 'Z', label: 'Z', shape: 'rect' }] };
    const missing = await renderView(stripped, extra).then(() => '', (e: Error) => e.message);
    const bad = await renderView('flowchart LR\n  A --> ', parsed.model).then(() => '', (e: Error) => e.message);
    return { missing, bad: bad.length > 0, leftover: document.body.childElementCount - bodyBefore };
  }, basic);
  expect(r.missing).toContain('Z');
  expect(r.bad).toBe(true);
  expect(r.leftover).toBe(0);
});
