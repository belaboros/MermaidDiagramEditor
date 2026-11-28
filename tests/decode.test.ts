import { describe, expect, it } from 'vitest';
import { decodeFile } from '../src/decode';

const buf = (...b: number[]) => new Uint8Array(b).buffer;

describe('decodeFile', () => {
  it('notes and strips a leading UTF-8 BOM', () => {
    expect(decodeFile(buf(0xef, 0xbb, 0xbf, 0x41))).toEqual({ text: 'A', bom: true, utf8: true });
  });

  it('decodes plain UTF-8 without a BOM', () => {
    expect(decodeFile(buf(0x41, 0xc3, 0xa4))).toEqual({ text: 'Aä', bom: false, utf8: true });
  });

  it('falls back to a lenient decode for invalid UTF-8 and marks it', () => {
    expect(decodeFile(buf(0x41, 0xe4))).toEqual({ text: 'A�', bom: false, utf8: false });
  });

  it('still notes a BOM on an otherwise invalid file', () => {
    expect(decodeFile(buf(0xef, 0xbb, 0xbf, 0xe4))).toEqual({ text: '�', bom: true, utf8: false });
  });
});
