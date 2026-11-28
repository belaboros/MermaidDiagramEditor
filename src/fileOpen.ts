import { decodeFile } from './decode';
import type { PermissionHandle, PickerWindow } from './fsa';

export interface PickedFile {
  name: string;
  text: string;
  /** Absent means false. */
  bom?: boolean;
  /** Absent means true; false when the bytes were not valid UTF-8. */
  utf8?: boolean;
  handle?: FileSystemFileHandle;
}

/**
 * Lets the user pick a .mmd/.mermaid file. With the File System Access API the handle is kept
 * (readwrite is requested, but a refusal or error still opens the file); otherwise a hidden
 * file input is used and there is no handle. Resolves null when the user cancels. Never writes.
 */
export async function openFile(): Promise<PickedFile | null> {
  const w = window as PickerWindow;
  if (typeof w.showOpenFilePicker !== 'function') return openWithInput();
  let handle: FileSystemFileHandle;
  try {
    [handle] = await w.showOpenFilePicker({ types: [{ accept: { 'text/plain': ['.mmd', '.mermaid'] } }] });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
  if (!handle) return null;
  try {
    await (handle as PermissionHandle).requestPermission?.({ mode: 'readwrite' });
  } catch {
    // Declined or unsupported: the file still opens and the handle is kept.
  }
  const file = await handle.getFile();
  return { name: file.name, ...decodeFile(await file.arrayBuffer()), handle };
}

function openWithInput(): Promise<PickedFile | null> {
  return new Promise((resolve, reject) => {
    // A fresh input each time, so picking the same file twice still fires `change`.
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.mmd,.mermaid';
    input.hidden = true;
    document.body.appendChild(input);
    const done = () => input.remove();
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      done();
      if (!file) return resolve(null);
      file.arrayBuffer().then((bytes) => resolve({ name: file.name, ...decodeFile(bytes) }), reject);
    });
    input.addEventListener('cancel', () => {
      done();
      resolve(null);
    });
    input.click();
  });
}
