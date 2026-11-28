// Restore on open: stored positions are applied to existing nodes, everything else is untouched.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const fixtureText = (name: string) => readFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url), 'utf8');
const BASIC = fixtureText('basic.mmd');

type Positions = Record<string, { x: number; y: number }>;

async function openText(page: Page, name: string, text: string): Promise<{ positions: Positions; message: string }> {
  await page.evaluate(([n, t]) => window.__mde.app.open({ name: n!, text: t! }), [name, text]);
  return page.evaluate(() => ({
    positions: JSON.parse(JSON.stringify(window.__mde.app.current()?.positions ?? {})) as Positions,
    message: document.querySelector('#message')!.textContent ?? '',
  }));
}

const block = (...lines: string[]) => `\n%% mde-layout begin v1\n${lines.join('\n')}\n%% mde-layout end\n`;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__mde?.app !== undefined);
});

test('restores stored ids, skips stale ids, keeps Mermaid centres for the rest', async ({ page }) => {
  const auto = (await openText(page, 'plain.mmd', BASIC)).positions;
  expect(Object.keys(auto).sort()).toEqual(['A', 'B', 'C', 'D']);

  const saved = await openText(page, 'saved-layout.mmd', fixtureText('saved-layout.mmd'));
  expect(saved.message).toBe('');
  expect(saved.positions).toEqual({
    A: { x: 10, y: 20.5 },
    B: { x: -30, y: 40 },
    C: { x: 150, y: -60.25 },
    D: auto.D,
  });
});

test('ids like __proto__ and toString open cleanly and real ids are still restored', async ({ page }) => {
  const auto = (await openText(page, 'plain.mmd', BASIC)).positions;
  const r = await openText(page, 'proto.mmd', BASIC + block('%% __proto__ 1 2', '%% toString 3 4', '%% A 7 8'));
  expect(r.message).toBe('');
  expect(r.positions).toEqual({ ...auto, A: { x: 7, y: 8 } });
  expect(await page.evaluate(() => ({} as Record<string, unknown>).x === undefined && ({} as Record<string, unknown>).constructor === Object)).toBe(true);
});

const malformed: [string, string][] = [
  ['unterminated begin', BASIC + '\n%% mde-layout begin v1\n%% A 7 8\n'],
  ['stray end', BASIC + '\n%% A 7 8\n%% mde-layout end\n'],
  ['non-entry line between markers', BASIC + block('%% A 7 8', '%% not an entry')],
  ['NaN between markers', BASIC + block('%% A NaN 8')],
  ['Infinity between markers', BASIC + block('%% A Infinity 8')],
  ['text after the end marker', BASIC + block('%% A 7 8') + '%% trailing comment\n'],
];
for (const [label, text] of malformed) {
  test(`marker file with ${label} restores nothing`, async ({ page }) => {
    const auto = (await openText(page, 'plain.mmd', BASIC)).positions;
    const r = await openText(page, 'x.mmd', text);
    expect(r.message).toBe('');
    expect(r.positions).toEqual(auto);
  });
}
