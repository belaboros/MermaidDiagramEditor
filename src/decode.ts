export interface DecodedFile {
  text: string;
  bom: boolean;
  utf8: boolean;
}

/**
 * Decodes file bytes as strict UTF-8. A leading byte-order mark is stripped from `text` and noted
 * in `bom`. Bytes that are not valid UTF-8 still decode (leniently, with replacement characters)
 * and are marked `utf8: false`.
 */
export function decodeFile(bytes: ArrayBuffer): DecodedFile {
  let utf8 = true;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    utf8 = false;
    text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  }
  const bom = text.startsWith('﻿');
  return { text: bom ? text.slice(1) : text, bom, utf8 };
}
