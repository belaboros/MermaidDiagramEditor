import { decodeFile } from './decode';
import type { PermissionHandle, WritableHandle } from './fsa';

export type SaveResult = 'saved' | 'declined' | 'changed' | 'failed';

const BOM = '﻿';
const READWRITE = { mode: 'readwrite' } as const;

/** Resolves true when write permission is (or becomes, on this click) granted. Never throws. */
async function ensurePermission(handle: PermissionHandle): Promise<boolean> {
  try {
    if (handle.queryPermission && (await handle.queryPermission(READWRITE)) === 'granted') return true;
    if (!handle.requestPermission) return !handle.queryPermission;
    return (await handle.requestPermission(READWRITE)) === 'granted';
  } catch {
    return false;
  }
}

/**
 * Writes `text` to the handle unless the file on disk no longer matches the baseline `onDisk`.
 * The permission check is the first await so the request can use the click's user activation.
 * Never throws.
 */
export async function saveToHandle(
  handle: FileSystemFileHandle,
  onDisk: { text: string; bom: boolean },
  text: string,
  bom: boolean,
): Promise<SaveResult> {
  if (!(await ensurePermission(handle as PermissionHandle))) return 'declined';
  let writable: FileSystemWritableFileStream | undefined;
  try {
    const current = decodeFile(await (await handle.getFile()).arrayBuffer());
    if (current.text !== onDisk.text || current.bom !== onDisk.bom) return 'changed';
    const createWritable = (handle as WritableHandle).createWritable;
    if (!createWritable) return 'failed';
    writable = await createWritable.call(handle);
    await writable.write((bom ? BOM : '') + text);
    await writable.close();
    return 'saved';
  } catch {
    try {
      await writable?.abort();
    } catch {
      /* already failed */
    }
    return 'failed';
  }
}

/**
 * How long the Blob URL outlives the click. Safari and Firefox (the browsers that use this
 * fallback) fetch the blob after click() returns, so an immediate revoke can break the download.
 */
const REVOKE_DELAY_MS = 30_000;

/** Starts a browser download of the text. Throws if it cannot start. */
export function download(name: string, text: string, bom: boolean): void {
  const url = URL.createObjectURL(new Blob([(bom ? BOM : '') + text], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  }
}
