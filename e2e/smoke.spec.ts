// T8: the real app shell — Open/Fit buttons, the open pipeline, pan/zoom canvas and drag.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const fixture = (name: string) => `tests/fixtures/${name}`;
const fixtureText = (name: string) => readFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url), 'utf8');

type Box = { x: number; y: number; width: number; height: number };

/** Opens `name` through the Open button and the fallback <input type="file">. */
async function openViaInput(page: Page, name: string): Promise<void> {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open' }).click()]);
  await chooser.setFiles(fixture(name));
}

async function waitForName(page: Page, name: string): Promise<void> {
  await page.waitForFunction((n) => window.__mde.app.current()?.name === n, name);
}

async function nodeBox(page: Page, id: string): Promise<Box> {
  return page.evaluate((i) => {
    const r = window.__mde.app.view()!.nodeEl(i).getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, id);
}

/** Screen position of the end point of edge `index`'s path. */
async function edgeEnd(page: Page, index: number): Promise<{ x: number; y: number }> {
  return page.evaluate((i) => {
    const path = window.__mde.app.view()!.edgeEl(i);
    const p = path.getPointAtLength(path.getTotalLength());
    const s = new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM()!);
    return { x: s.x, y: s.y };
  }, index);
}

test.describe('without the File System Access API', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker;
    });
    await page.goto('/');
    await page.waitForFunction(() => window.__mde?.app !== undefined);
  });

  test('opens basic.mmd fitted, drags A, refuses rounded.mmd without losing the drag', async ({ page }) => {
    await openViaInput(page, 'basic.mmd');
    await waitForName(page, 'basic.mmd');
    await expect(page.locator('#message')).toHaveText('');

    // Every node and edge is visible and inside the canvas (fitted).
    const canvas = (await page.locator('#canvas').boundingBox())!;
    const inside = (b: Box) =>
      b.width > 0 && b.height > 0 &&
      b.x >= canvas.x - 0.5 && b.y >= canvas.y - 0.5 &&
      b.x + b.width <= canvas.x + canvas.width + 0.5 && b.y + b.height <= canvas.y + canvas.height + 0.5;
    for (const id of ['A', 'B', 'C', 'D']) {
      await expect(page.locator('#canvas g.node').filter({ hasText: { A: 'Alpha', B: 'Beta', C: 'Gamma', D: 'Delta' }[id] })).toBeVisible();
      expect(inside(await nodeBox(page, id))).toBe(true);
    }
    const edgeBoxes = await page.evaluate(() =>
      [0, 1, 2, 3, 4, 5].map((i) => {
        const r = window.__mde.app.view()!.edgeEl(i).getBoundingClientRect();
        return { x: r.x, y: r.y, width: Math.max(r.width, 1), height: Math.max(r.height, 1) };
      }),
    );
    for (const b of edgeBoxes) expect(inside(b)).toBe(true);
    // Fitted: the diagram spans most of the canvas in at least one dimension.
    const all = await page.evaluate(() => {
      const r = window.__mde.app.view()!.root.getBoundingClientRect();
      return { width: r.width, height: r.height };
    });
    expect(Math.max(all.width / canvas.width, all.height / canvas.height)).toBeGreaterThan(0.8);

    // Drag A by mouse.
    const a0 = await nodeBox(page, 'A');
    const e0 = await edgeEnd(page, 0); // A -->|yes| C; its start sits on A
    const s0 = await page.evaluate(() => {
      const path = window.__mde.app.view()!.edgeEl(0);
      const p = path.getPointAtLength(0);
      const s = new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM()!);
      return { x: s.x, y: s.y };
    });
    const cx = a0.x + a0.width / 2;
    const cy = a0.y + a0.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 50, cy + 60, { steps: 5 });
    await page.mouse.move(cx + 100, cy + 120, { steps: 5 });
    await page.mouse.up();
    const a1 = await nodeBox(page, 'A');
    expect(a1.x - a0.x).toBeCloseTo(100, 0);
    expect(a1.y - a0.y).toBeCloseTo(120, 0);
    const s1 = await page.evaluate(() => {
      const path = window.__mde.app.view()!.edgeEl(0);
      const p = path.getPointAtLength(0);
      const s = new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM()!);
      return { x: s.x, y: s.y };
    });
    const e1 = await edgeEnd(page, 0);
    // The end attached to A moved with it; the edge end point was redrawn.
    expect(Math.hypot(s1.x - s0.x, s1.y - s0.y)).toBeGreaterThan(50);
    expect(Math.hypot(e1.x - e0.x, e1.y - e0.y) + Math.hypot(s1.x - s0.x, s1.y - s0.y)).toBeGreaterThan(50);
    const draggedA = await page.evaluate(() => ({ ...window.__mde.app.current()!.positions.A }));

    // rounded.mmd is refused; the message names the shape and A stays where it was dropped.
    await openViaInput(page, 'rounded.mmd');
    await expect(page.locator('#message')).toContainText('"round"');
    expect(await page.evaluate(() => window.__mde.app.current()!.name)).toBe('basic.mmd');
    expect(await page.evaluate(() => ({ ...window.__mde.app.current()!.positions.A }))).toEqual(draggedA);
    const a2 = await nodeBox(page, 'A');
    expect(a2.x).toBeCloseTo(a1.x, 1);
    expect(a2.y).toBeCloseTo(a1.y, 1);
  });

  test('markup.mmd: the message shows <img literally and no img element exists', async ({ page }) => {
    await openViaInput(page, 'markup.mmd');
    await expect(page.locator('#message')).toContainText('<img');
    expect(await page.locator('img').count()).toBe(0);
    expect(await page.evaluate(() => window.__mde.app.current())).toBeNull();
  });

  for (const name of ['init-directive.mmd', 'frontmatter.mmd']) {
    test(`${name} opens`, async ({ page }) => {
      await openViaInput(page, name);
      await waitForName(page, name);
      await expect(page.locator('#canvas g.node')).toHaveCount(2);
      await expect(page.locator('#message')).toHaveText('');
    });
  }

  test('a file with another extension is refused and leaves the diagram', async ({ page }) => {
    await page.evaluate((t) => window.__mde.app.open({ name: 'basic.mmd', text: t }), fixtureText('basic.mmd'));
    await page.evaluate(() => window.__mde.app.open({ name: 'notes.txt', text: 'flowchart LR\n  X --> Y' }));
    await expect(page.locator('#message')).toContainText('notes.txt');
    expect(await page.evaluate(() => window.__mde.app.current()!.name)).toBe('basic.mmd');
    await expect(page.locator('#canvas g.node')).toHaveCount(4);
  });

  test('wheel zooms around the pointer and Fit returns to the fitted view', async ({ page }) => {
    await page.evaluate((t) => window.__mde.app.open({ name: 'basic.mmd', text: t }), fixtureText('basic.mmd'));
    const fitted = await nodeBox(page, 'C');
    const canvas = (await page.locator('#canvas').boundingBox())!;
    // Pointer away from the canvas origin, so a missing canvas offset or a centre anchor shows.
    const pointer = { x: canvas.x + canvas.width * 0.3, y: canvas.y + canvas.height * 0.7 };
    const underPointer = () =>
      page.evaluate((p) => {
        const q = new DOMPoint(p.x, p.y).matrixTransform(window.__mde.app.view()!.root.getScreenCTM()!.inverse());
        return { x: q.x, y: q.y };
      }, pointer);
    const before = await underPointer();
    await page.mouse.move(pointer.x, pointer.y);
    await page.mouse.wheel(0, -300);
    await expect.poll(async () => (await nodeBox(page, 'C')).width).toBeGreaterThan(fitted.width * 1.2);
    // The diagram point under the pointer stays under the pointer.
    const after = await underPointer();
    expect(Math.abs(after.x - before.x)).toBeLessThan(1);
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
    await page.getByRole('button', { name: 'Fit' }).click();
    const back = await nodeBox(page, 'C');
    expect(back.x).toBeCloseTo(fitted.x, 1);
    expect(back.width).toBeCloseTo(fitted.width, 1);
  });

  test('background drag pans', async ({ page }) => {
    await page.evaluate((t) => window.__mde.app.open({ name: 'basic.mmd', text: t }), fixtureText('basic.mmd'));
    const b0 = await nodeBox(page, 'C');
    const canvas = (await page.locator('#canvas').boundingBox())!;
    await page.mouse.move(canvas.x + 5, canvas.y + canvas.height - 5);
    await page.mouse.down();
    await page.mouse.move(canvas.x + 45, canvas.y + canvas.height - 35, { steps: 4 });
    await page.mouse.up();
    const b1 = await nodeBox(page, 'C');
    expect(b1.x - b0.x).toBeCloseTo(40, 0);
    expect(b1.y - b0.y).toBeCloseTo(-30, 0);
  });
});

test('a render failure keeps the current diagram (AR-2)', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__mdeTest = {
      wrapRenderView: (real: (...a: unknown[]) => Promise<unknown>) => (...a: unknown[]) =>
        (window as any).__failRender ? Promise.reject(new Error('stubbed render failure')) : real(...a),
    };
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__mde?.app !== undefined);
  await page.evaluate((t) => window.__mde.app.open({ name: 'basic.mmd', text: t }), fixtureText('basic.mmd'));
  await page.evaluate(() => ((window as any).__failRender = true));
  await page.evaluate(() => window.__mde.app.open({ name: 'other.mmd', text: 'flowchart LR\n  X[Ex] --> Y[Why]' }));
  await expect(page.locator('#message')).toHaveText('The diagram could not be displayed.');
  expect(await page.evaluate(() => window.__mde.app.current()!.name)).toBe('basic.mmd');
  await expect(page.locator('#canvas g.node')).toHaveCount(4);
  await expect(page.locator('#canvas svg')).toHaveCount(1);
});

test('of two overlapping opens the latter wins', async ({ page }) => {
  await page.addInitScript(() => {
    let calls = 0;
    (window as any).__mdeTest = {
      wrapRenderView: (real: (...a: unknown[]) => Promise<unknown>) => async (...a: unknown[]) => {
        const first = ++calls === 1;
        const v = await real(...a);
        if (first) await new Promise<void>((r) => ((window as any).__releaseFirst = r));
        return v;
      },
    };
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__mde?.app !== undefined);
  await page.evaluate((t) => {
    (window as any).__firstDone = window.__mde.app.open({ name: 'first.mmd', text: t });
  }, fixtureText('basic.mmd'));
  await page.waitForFunction(() => typeof (window as any).__releaseFirst === 'function');
  await page.evaluate(() => window.__mde.app.open({ name: 'second.mmd', text: 'flowchart LR\n  X[Ex] --> Y[Why]' }));
  expect(await page.evaluate(() => window.__mde.app.current()!.name)).toBe('second.mmd');
  await page.evaluate(async () => {
    (window as any).__releaseFirst();
    await (window as any).__firstDone;
  });
  expect(await page.evaluate(() => window.__mde.app.current()!.name)).toBe('second.mmd');
  await expect(page.locator('#canvas g.node')).toHaveText(['Ex', 'Why']);
  await expect(page.locator('#canvas svg')).toHaveCount(1);
  await expect(page.locator('#message')).toHaveText('');
  // The abandoned render's off-screen host was disposed.
  expect(await page.locator('body > div[aria-hidden="true"]').count()).toBe(0);
});

test('a declined readwrite permission still opens the file and keeps the handle (AC7)', async ({ page }) => {
  const text = fixtureText('basic.mmd');
  await page.addInitScript((t) => {
    const handle = {
      kind: 'file',
      name: 'basic.mmd',
      getFile: async () => new File([t], 'basic.mmd', { type: 'text/plain' }),
      requestPermission: async (desc: unknown) => {
        (window as any).__permissionArgs = [...((window as any).__permissionArgs ?? []), desc];
        return 'denied';
      },
      queryPermission: async () => 'prompt',
    };
    (window as any).__stubHandle = handle;
    (window as any).showOpenFilePicker = async (opts: unknown) => {
      (window as any).__pickerOpts = opts;
      return [handle];
    };
  }, text);
  await page.goto('/');
  await page.waitForFunction(() => window.__mde?.app !== undefined);
  await page.getByRole('button', { name: 'Open' }).click();
  await waitForName(page, 'basic.mmd');
  await expect(page.locator('#canvas g.node')).toHaveCount(4);
  expect(await page.evaluate(() => window.__mde.app.current()!.handle === (window as any).__stubHandle)).toBe(true);
  expect(await page.evaluate(() => (window as any).__pickerOpts)).toEqual({
    types: [{ accept: { 'text/plain': ['.mmd', '.mermaid'] } }],
  });
  expect(await page.evaluate(() => (window as any).__permissionArgs)).toEqual([{ mode: 'readwrite' }]);
});

test.describe('with a stubbed File System Access picker', () => {
  test.beforeEach(async ({ page }) => {
    const text = fixtureText('basic.mmd');
    await page.addInitScript((t) => {
      const handle = {
        kind: 'file',
        name: 'basic.mmd',
        getFile: async () => new File([t], 'basic.mmd', { type: 'text/plain' }),
        requestPermission: async (desc: unknown) => {
          (window as any).__permissionArgs = [...((window as any).__permissionArgs ?? []), desc];
          if ((window as any).__permissionThrows) throw new DOMException('blocked', 'SecurityError');
          return 'granted';
        },
      };
      (window as any).__stubHandle = handle;
      (window as any).showOpenFilePicker = async () => {
        const fail = (window as any).__pickerFails;
        if (fail === 'abort') throw new DOMException('cancelled', 'AbortError');
        if (fail === 'error') throw new Error('picker broke');
        return [handle];
      };
    }, text);
    await page.goto('/');
    await page.waitForFunction(() => window.__mde?.app !== undefined);
  });

  test('a throwing readwrite request still opens the file and keeps the handle', async ({ page }) => {
    await page.evaluate(() => ((window as any).__permissionThrows = true));
    await page.getByRole('button', { name: 'Open' }).click();
    await waitForName(page, 'basic.mmd');
    expect(await page.evaluate(() => window.__mde.app.current()!.handle === (window as any).__stubHandle)).toBe(true);
    expect(await page.evaluate(() => (window as any).__permissionArgs)).toEqual([{ mode: 'readwrite' }]);
    await expect(page.locator('#message')).toHaveText('');
  });

  test('cancelling the picker shows no message and keeps the open diagram', async ({ page }) => {
    await page.evaluate((t) => window.__mde.app.open({ name: 'shown.mmd', text: t }), fixtureText('basic.mmd'));
    await page.evaluate(() => ((window as any).__pickerFails = 'abort'));
    await page.getByRole('button', { name: 'Open' }).click();
    // Let the rejected picker promise settle before asserting nothing changed.
    await page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
    await expect(page.locator('#message')).toHaveText('');
    expect(await page.evaluate(() => window.__mde.app.current()!.name)).toBe('shown.mmd');
    await expect(page.locator('#canvas g.node')).toHaveCount(4);
  });

  test('a picker error shows a message and keeps the open diagram', async ({ page }) => {
    await page.evaluate((t) => window.__mde.app.open({ name: 'shown.mmd', text: t }), fixtureText('basic.mmd'));
    await page.evaluate(() => ((window as any).__pickerFails = 'error'));
    await page.getByRole('button', { name: 'Open' }).click();
    await expect(page.locator('#message')).toHaveText('The file could not be opened.');
    expect(await page.evaluate(() => window.__mde.app.current()!.name)).toBe('shown.mmd');
  });
});
