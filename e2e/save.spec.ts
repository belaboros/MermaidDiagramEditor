// Save: rewrite the opened file in place through its handle, or download it without one.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const fixtureBytes = (name: string) => readFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url));
const fixtureText = (name: string) => fixtureBytes(name).toString('utf8');

type Positions = Record<string, { x: number; y: number }>;

interface FsStub {
  name: string;
  bytes: Uint8Array;
  /** Bytes of every completed (closed) write, in order. */
  writes: number[][];
  createCalls: number;
  permission: PermissionState;
  failCreate: number;
  gate: Promise<void> | null;
  release: () => void;
  hold(): void;
  setFile(name: string, bytes: number[]): void;
}

declare global {
  interface Window {
    __fs: FsStub;
  }
}

/**
 * Fake File System Access API: one file (name + bytes) behind one handle. Writes are buffered and
 * only land on "disk" (and in `writes`) on close. `hold()` makes createWritable wait for `release()`;
 * `failCreate` makes that many createWritable calls throw; `permission` answers query/request.
 */
async function installFsStub(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const fs = {
      name: 'basic.mmd',
      bytes: new Uint8Array(),
      writes: [] as number[][],
      createCalls: 0,
      permission: 'granted' as PermissionState,
      failCreate: 0,
      gate: null as Promise<void> | null,
      release: () => {},
      hold() {
        fs.gate = new Promise<void>((r) => (fs.release = r));
      },
      setFile(name: string, bytes: number[]) {
        fs.name = name;
        fs.bytes = new Uint8Array(bytes);
      },
    };
    const handle = {
      kind: 'file',
      get name() {
        return fs.name;
      },
      getFile: async () => new File([fs.bytes], fs.name),
      queryPermission: async () => fs.permission,
      requestPermission: async () => fs.permission,
      isSameEntry: async (other: unknown) => other === handle,
      createWritable: async () => {
        fs.createCalls++;
        if (fs.gate) await fs.gate;
        if (fs.failCreate > 0) {
          fs.failCreate--;
          throw new DOMException('Cannot write', 'NoModificationAllowedError');
        }
        let buffered: number[] = [];
        return {
          write: async (chunk: string) => {
            buffered = buffered.concat(Array.from(new TextEncoder().encode(chunk)));
          },
          close: async () => {
            fs.bytes = new Uint8Array(buffered);
            fs.writes.push(buffered);
          },
          abort: async () => {
            buffered = [];
          },
        };
      },
    };
    (window as unknown as { __fs: unknown }).__fs = fs;
    (window as unknown as { showOpenFilePicker: unknown }).showOpenFilePicker = async () => [handle];
  });
}

/** Puts `bytes` on the stub's disk as `name` and opens it through the picker. */
async function openStub(page: Page, name: string, bytes: Buffer | number[]): Promise<void> {
  await page.evaluate(([n, b]) => window.__fs.setFile(n as string, b as number[]), [name, Array.from(bytes)] as const);
  await page.evaluate(() => window.__mde.app.openFromPicker());
  await expect.poll(() => page.evaluate(() => window.__mde.app.current()?.name)).toBe(name);
}

const writes = (page: Page) => page.evaluate(() => window.__fs.writes.map((w) => w.slice()));
const diskBytes = (page: Page) => page.evaluate(() => Array.from(window.__fs.bytes));
const positions = (page: Page) =>
  page.evaluate(() => JSON.parse(JSON.stringify(window.__mde.app.current()?.positions ?? {})) as Positions);
const message = (page: Page) => page.locator('#message');

/** Drags node `id` by (dx, dy) screen pixels. */
async function drag(page: Page, id: string, dx: number, dy: number): Promise<void> {
  const b = await page.evaluate((i) => {
    const r = window.__mde.app.view()!.nodeEl(i).getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, id);
  await page.mouse.move(b.x, b.y);
  await page.mouse.down();
  await page.mouse.move(b.x + dx / 2, b.y + dy / 2, { steps: 4 });
  await page.mouse.move(b.x + dx, b.y + dy, { steps: 4 });
  await page.mouse.up();
}

const BEGIN = '%% mde-layout begin v1';
/** Byte-preserving text (latin1) of the bytes with the trailing editor block cut off. */
function stripBlock(bytes: Buffer | number[]): string {
  const s = Buffer.from(bytes).toString('latin1');
  const i = s.lastIndexOf(BEGIN);
  if (i < 0) return s;
  return s.slice(0, s[i - 2] === '\r' ? i - 2 : i - 1);
}
const blockCount = (bytes: Buffer | number[]) => Buffer.from(bytes).toString('latin1').split(BEGIN).length - 1;
const saveBtn = (page: Page) => page.getByRole('button', { name: 'Save' });

test.describe('with the File System Access API', () => {
  test.beforeEach(async ({ page }) => {
    await installFsStub(page);
    await page.goto('/');
    await page.waitForFunction(() => window.__mde?.app !== undefined);
  });

  test('AC1: drag, Save rewrites the same file once; the bytes minus the block equal the fixture', async ({ page }) => {
    await expect(saveBtn(page)).toBeDisabled();
    await openStub(page, 'basic.mmd', fixtureBytes('basic.mmd'));
    await expect(saveBtn(page)).toBeEnabled();
    await drag(page, 'A', 80, 60);
    await page.evaluate(() => window.__mde.app.save());
    await expect(message(page)).toHaveText('Saved "basic.mmd".');
    const w = await writes(page);
    expect(w).toHaveLength(1);
    expect(await page.evaluate(() => window.__fs.name)).toBe('basic.mmd');
    expect(stripBlock(w[0]!)).toBe(fixtureBytes('basic.mmd').toString('latin1'));
    expect(blockCount(w[0]!)).toBe(1);
    // The baseline is now the written text.
    expect(await page.evaluate(() => window.__mde.app.current()!.onDisk)).toBe(Buffer.from(w[0]!).toString('utf8'));
  });

  test('AC2/AC3: reopening the saved file restores every position (within 0.1) and renders', async ({ page }) => {
    await openStub(page, 'basic.mmd', fixtureBytes('basic.mmd'));
    await drag(page, 'A', 90, 70);
    await drag(page, 'D', -40, 50);
    const before = await positions(page);
    await saveBtn(page).click();
    await expect(message(page)).toHaveText('Saved "basic.mmd".');

    const saved = await diskBytes(page);
    await openStub(page, 'other.mmd', fixtureBytes('frontmatter.mmd'));
    await openStub(page, 'basic.mmd', saved);
    await expect(message(page)).toHaveText('');
    const after = await positions(page);
    expect(Object.keys(after).sort()).toEqual(['A', 'B', 'C', 'D']);
    for (const id of Object.keys(before)) {
      expect(Math.abs(after[id]!.x - before[id]!.x)).toBeLessThanOrEqual(0.1);
      expect(Math.abs(after[id]!.y - before[id]!.y)).toBeLessThanOrEqual(0.1);
    }
    await expect(page.locator('#canvas g.node')).toHaveCount(4);
    expect(await page.evaluate(() => [0, 1, 2, 3, 4, 5].every((i) => !!window.__mde.app.view()!.edgeEl(i)))).toBe(true);
  });

  for (const name of ['basic.mmd', 'frontmatter.mmd', 'init-directive.mmd', 'bom.mmd', 'crlf-comments.mmd', 'saved-layout.mmd']) {
    test(`AC4: ${name} is byte-identical outside the block; saving again leaves one block`, async ({ page }) => {
      const original = fixtureBytes(name);
      await openStub(page, name, original);
      await page.evaluate(() => window.__mde.app.save());
      await expect(message(page)).toHaveText(`Saved "${name}".`);
      await page.evaluate(() => window.__mde.app.save());
      const w = await writes(page);
      expect(w).toHaveLength(2);
      for (const bytes of w) {
        expect(stripBlock(bytes)).toBe(stripBlock(original));
        expect(blockCount(bytes)).toBe(1);
      }
      if (name === 'bom.mmd') expect(w[1]!.slice(0, 3)).toEqual([0xef, 0xbb, 0xbf]);
      if (name === 'crlf-comments.mmd') expect(Buffer.from(w[1]!).toString('latin1')).not.toMatch(/[^\r]\n/);
    });
  }

  test('AC6: declined permission writes nothing, keeps the moved layout', async ({ page }) => {
    await openStub(page, 'basic.mmd', fixtureBytes('basic.mmd'));
    await drag(page, 'A', 80, 60);
    const moved = await positions(page);
    await page.evaluate(() => (window.__fs.permission = 'denied'));
    let downloaded = false;
    page.on('download', () => (downloaded = true));
    await page.evaluate(() => window.__mde.app.save());
    await expect(message(page)).toHaveText('"basic.mmd" was not saved: write permission was declined.');
    expect(await writes(page)).toHaveLength(0);
    expect(Buffer.from(await diskBytes(page))).toEqual(fixtureBytes('basic.mmd'));
    expect(await positions(page)).toEqual(moved);
    expect(downloaded).toBe(false);
  });

  test('changed on disk: writes nothing and says so', async ({ page }) => {
    await openStub(page, 'basic.mmd', fixtureBytes('basic.mmd'));
    await page.evaluate(() => (window.__fs.bytes = new TextEncoder().encode('flowchart LR\n  X --> Y\n')));
    await page.evaluate(() => window.__mde.app.save());
    await expect(message(page)).toHaveText('"basic.mmd" changed on disk since it was opened; reopen it to apply your arrangement.');
    expect(await writes(page)).toHaveLength(0);
  });

  const grown = () => Buffer.concat([fixtureBytes('basic.mmd'), Buffer.from('  D --> E[Epsilon]\n')]);
  const near = (a: Positions, b: Positions, ids: string[]) => {
    for (const id of ids) {
      expect(Math.abs(a[id]!.x - b[id]!.x)).toBeLessThanOrEqual(0.1);
      expect(Math.abs(a[id]!.y - b[id]!.y)).toBeLessThanOrEqual(0.1);
    }
  };

  test('AC8: reopening a file that changed on disk reapplies the unsaved arrangement', async ({ page }) => {
    await openStub(page, 'basic.mmd', fixtureBytes('basic.mmd'));
    await page.evaluate((b) => (window.__fs.bytes = new Uint8Array(b)), Array.from(grown()));
    await drag(page, 'A', 90, 70);
    const before = await positions(page);
    await page.evaluate(() => window.__mde.app.save());
    await expect(message(page)).toHaveText('"basic.mmd" changed on disk since it was opened; reopen it to apply your arrangement.');

    await openStub(page, 'basic.mmd', grown());
    await expect(message(page)).toHaveText('Reapplied your unsaved arrangement to "basic.mmd".');
    const after = await positions(page);
    expect(Object.keys(after).sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
    near(after, before, ['A', 'B', 'C', 'D']);
    await expect(page.locator('#canvas g.node')).toHaveCount(5);
    expect(await writes(page)).toHaveLength(0);
  });

  test('AC8: opening a different file discards the pending arrangement', async ({ page }) => {
    await openStub(page, 'basic.mmd', fixtureBytes('basic.mmd'));
    const auto = await positions(page);
    await page.evaluate(() => (window.__fs.bytes = new TextEncoder().encode('flowchart LR\n  X --> Y\n')));
    await drag(page, 'A', 90, 70);
    await page.evaluate(() => window.__mde.app.save());
    await expect(message(page)).toHaveText('"basic.mmd" changed on disk since it was opened; reopen it to apply your arrangement.');

    await page.evaluate(
      (t) =>
        window.__mde.app.open({
          name: 'other.mmd',
          text: t,
          handle: { kind: 'file', name: 'other.mmd', isSameEntry: async () => false } as unknown as FileSystemFileHandle,
        }),
      fixtureText('frontmatter.mmd'),
    );
    await expect.poll(() => page.evaluate(() => window.__mde.app.current()?.name)).toBe('other.mmd');
    await expect(message(page)).toHaveText('');

    await openStub(page, 'basic.mmd', fixtureBytes('basic.mmd'));
    await expect(message(page)).toHaveText('');
    near(await positions(page), auto, ['A', 'B', 'C', 'D']);
  });

  test('AC10: a not-UTF-8 file opens; Save writes and downloads nothing', async ({ page }) => {
    await openStub(page, 'latin1.mmd', fixtureBytes('latin1.mmd'));
    let downloaded = false;
    page.on('download', () => (downloaded = true));
    await page.evaluate(() => window.__mde.app.save());
    await expect(message(page)).toHaveText('"latin1.mmd" was not saved: the file is not UTF-8 text.');
    expect(await page.evaluate(() => window.__fs.createCalls)).toBe(0);
    expect(Buffer.from(await diskBytes(page))).toEqual(fixtureBytes('latin1.mmd'));
    expect(downloaded).toBe(false);
  });

  test('AC11: a failed write keeps the baseline; the next Save succeeds', async ({ page }) => {
    await openStub(page, 'basic.mmd', fixtureBytes('basic.mmd'));
    await drag(page, 'A', 80, 60);
    await page.evaluate(() => (window.__fs.failCreate = 1));
    await page.evaluate(() => window.__mde.app.save());
    await expect(message(page)).toHaveText('"basic.mmd" was not saved: the file could not be read or written.');
    expect(await writes(page)).toHaveLength(0);
    expect(await page.evaluate(() => window.__mde.app.current()!.onDisk)).toBe(fixtureText('basic.mmd'));
    await page.evaluate(() => window.__mde.app.save());
    await expect(message(page)).toHaveText('Saved "basic.mmd".');
    expect(await writes(page)).toHaveLength(1);
  });

  test('a second Save while one is pending is ignored: one write', async ({ page }) => {
    await openStub(page, 'basic.mmd', fixtureBytes('basic.mmd'));
    await page.evaluate(() => window.__fs.hold());
    await saveBtn(page).click();
    await expect(saveBtn(page)).toBeDisabled();
    await saveBtn(page).click({ force: true });
    await page.evaluate(() => window.__mde.app.save());
    await expect(message(page)).not.toHaveText('Saved "basic.mmd".');
    await page.evaluate(() => window.__fs.release());
    await expect(message(page)).toHaveText('Saved "basic.mmd".');
    await expect(saveBtn(page)).toBeEnabled();
    expect(await page.evaluate(() => window.__fs.createCalls)).toBe(1);
    expect(await writes(page)).toHaveLength(1);
  });

  test('opening another file while a Save is pending leaves the new file untouched', async ({ page }) => {
    await openStub(page, 'basic.mmd', fixtureBytes('basic.mmd'));
    await page.evaluate(() => {
      (window as unknown as { __target: unknown }).__target = window.__mde.app.current();
      window.__fs.hold();
    });
    await saveBtn(page).click();
    const other = fixtureText('init-directive.mmd');
    await page.evaluate((t) => window.__mde.app.open({ name: 'init-directive.mmd', text: t }), other);
    await expect.poll(() => page.evaluate(() => window.__mde.app.current()?.name)).toBe('init-directive.mmd');
    await page.evaluate(() => window.__fs.release());
    await expect.poll(async () => (await writes(page)).length).toBe(1);
    await expect(saveBtn(page)).toBeEnabled();
    const w = await writes(page);
    expect(await page.evaluate(() => (window as unknown as { __target: { onDisk: string } }).__target.onDisk)).toBe(
      Buffer.from(w[0]!).toString('utf8'),
    );
    expect(await page.evaluate(() => window.__mde.app.current()!.onDisk)).toBe(other);
    await expect(message(page)).toHaveText('');
  });
});

test.describe('without the File System Access API', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker;
    });
    await page.goto('/');
    await page.waitForFunction(() => window.__mde?.app !== undefined);
  });

  test('AC7: Save downloads the file under its opened name', async ({ page }) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open' }).click()]);
    await chooser.setFiles('tests/fixtures/basic.mmd');
    await expect.poll(() => page.evaluate(() => window.__mde.app.current()?.name)).toBe('basic.mmd');
    await drag(page, 'A', 80, 60);
    const [dl] = await Promise.all([page.waitForEvent('download'), saveBtn(page).click()]);
    expect(dl.suggestedFilename()).toBe('basic.mmd');
    const bytes = readFileSync(await dl.path());
    expect(stripBlock(bytes)).toBe(fixtureBytes('basic.mmd').toString('latin1'));
    expect(blockCount(bytes)).toBe(1);
    await expect(message(page)).toHaveText('Downloaded "basic.mmd"; the original file was not overwritten.');
  });

  /** Opens a fixture through the hidden file input (the no-FSA open path). */
  async function openWithInput(page: Page, name: string): Promise<void> {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open' }).click()]);
    await chooser.setFiles(`tests/fixtures/${name}`);
    await expect.poll(() => page.evaluate(() => window.__mde.app.current()?.name)).toBe(name);
  }

  test('AC10: a not-UTF-8 file opened without a handle downloads nothing', async ({ page }) => {
    await openWithInput(page, 'latin1.mmd');
    let downloaded = false;
    page.on('download', () => (downloaded = true));
    await saveBtn(page).click();
    await expect(message(page)).toHaveText('"latin1.mmd" was not saved: the file is not UTF-8 text.');
    expect(downloaded).toBe(false);
  });

  test('AC7: a BOM file opened without a handle downloads with its BOM', async ({ page }) => {
    await openWithInput(page, 'bom.mmd');
    const [dl] = await Promise.all([page.waitForEvent('download'), saveBtn(page).click()]);
    expect(dl.suggestedFilename()).toBe('bom.mmd');
    const bytes = readFileSync(await dl.path());
    expect(Array.from(bytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(stripBlock(bytes)).toBe(fixtureBytes('bom.mmd').toString('latin1'));
  });
});
