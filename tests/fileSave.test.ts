import { afterEach, describe, expect, it, vi } from 'vitest';
import { download, saveToHandle } from '../src/fileSave';

const BOM = '﻿';
const enc = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

interface Opts {
  query?: PermissionState;
  request?: PermissionState;
  disk?: string;
  getFileRejects?: boolean;
  writeRejects?: boolean;
}

function fakeHandle(o: Opts = {}) {
  const writable = {
    write: vi.fn(async () => {
      if (o.writeRejects) throw new Error('disk full');
    }),
    close: vi.fn(async () => {}),
    abort: vi.fn(async () => {}),
  };
  const handle = {
    queryPermission: vi.fn(async () => o.query ?? 'granted'),
    requestPermission: vi.fn(async () => o.request ?? 'granted'),
    getFile: vi.fn(async () => {
      if (o.getFileRejects) throw new Error('gone');
      return { arrayBuffer: async () => enc(o.disk ?? '') };
    }),
    createWritable: vi.fn(async () => writable),
  };
  return { handle: handle as unknown as FileSystemFileHandle, h: handle, writable };
}

describe('saveToHandle', () => {
  it('declines without touching the file when permission is not granted', async () => {
    const { handle, h } = fakeHandle({ query: 'prompt', request: 'denied' });
    const r = await saveToHandle(handle, { text: 'a', bom: false }, 'b', false);
    expect(r).toBe('declined');
    expect(h.getFile).not.toHaveBeenCalled();
    expect(h.createWritable).not.toHaveBeenCalled();
  });

  it('writes BOM plus text and closes when granted and unchanged', async () => {
    const { handle, writable } = fakeHandle({ disk: BOM + 'old' });
    const r = await saveToHandle(handle, { text: 'old', bom: true }, 'new', true);
    expect(r).toBe('saved');
    expect(writable.write).toHaveBeenCalledWith(BOM + 'new');
    expect(writable.close).toHaveBeenCalled();
  });

  it('returns changed and writes nothing when disk text differs', async () => {
    const { handle, h } = fakeHandle({ disk: 'other' });
    const r = await saveToHandle(handle, { text: 'old', bom: false }, 'new', false);
    expect(r).toBe('changed');
    expect(h.createWritable).not.toHaveBeenCalled();
  });

  it('returns changed when only the BOM differs', async () => {
    const { handle, h } = fakeHandle({ disk: BOM + 'old' });
    const r = await saveToHandle(handle, { text: 'old', bom: false }, 'new', false);
    expect(r).toBe('changed');
    expect(h.createWritable).not.toHaveBeenCalled();
  });

  it('returns failed when getFile rejects', async () => {
    const { handle } = fakeHandle({ getFileRejects: true });
    expect(await saveToHandle(handle, { text: 'a', bom: false }, 'b', false)).toBe('failed');
  });

  it('aborts the writable and returns failed when write rejects', async () => {
    const { handle, writable } = fakeHandle({ disk: 'old', writeRejects: true });
    const r = await saveToHandle(handle, { text: 'old', bom: false }, 'new', false);
    expect(r).toBe('failed');
    expect(writable.abort).toHaveBeenCalled();
  });

  it('requests permission when query is not granted, and proceeds if granted', async () => {
    const { handle, h } = fakeHandle({ query: 'prompt', request: 'granted', disk: 'old' });
    expect(await saveToHandle(handle, { text: 'old', bom: false }, 'new', false)).toBe('saved');
    expect(h.requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' });
  });

  it('declines when a permission call throws', async () => {
    const { handle, h } = fakeHandle();
    h.queryPermission.mockRejectedValue(new Error('x'));
    expect(await saveToHandle(handle, { text: 'a', bom: false }, 'b', false)).toBe('declined');
  });

  it('returns failed when createWritable is missing', async () => {
    const { handle } = fakeHandle({ disk: 'old' });
    delete (handle as unknown as Record<string, unknown>).createWritable;
    expect(await saveToHandle(handle, { text: 'old', bom: false }, 'new', false)).toBe('failed');
  });
});

describe('download', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('clicks an <a download> pointing at a Blob URL and revokes it later', () => {
    vi.useFakeTimers();
    const create = vi.fn((_b: Blob) => 'blob:fake');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    let clicked: HTMLAnchorElement | undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked = this;
    });
    download('d.mmd', 'graph TD', true);
    expect(clicked?.download).toBe('d.mmd');
    expect(clicked?.getAttribute('href')).toBe('blob:fake');
    expect(create.mock.calls[0][0].size).toBe(new Blob([BOM + 'graph TD']).size);
    expect(document.body.contains(clicked!)).toBe(false);
    expect(revoke).not.toHaveBeenCalled();
    // Safari/Firefox fetch the blob after click() returns, so the URL must outlive it.
    vi.advanceTimersByTime(29_999);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revoke).toHaveBeenCalledWith('blob:fake');
  });
});
