/** 32-bit FNV-1a of a string's UTF-8 bytes: the same text gives the same colours on every run. */
export function hash(text: string): number {
  let value = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    value = Math.imul(value ^ byte, 0x01000193);
  }
  return value >>> 0;
}
