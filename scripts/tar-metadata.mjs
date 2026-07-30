import { gunzipSync } from "node:zlib";

function field(buffer, start, length) {
  return buffer
    .subarray(start, start + length)
    .toString("utf8")
    .replace(/\0.*$/s, "")
    .trim();
}

function octal(buffer, start, length) {
  const value = field(buffer, start, length);
  return value ? Number.parseInt(value, 8) : 0;
}

export function tarMetadata(gzipBuffer) {
  const tar = gunzipSync(gzipBuffer);
  const entries = [];
  let offset = 0;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) {
      break;
    }
    const name = field(header, 0, 100);
    const prefix = field(header, 345, 155);
    const size = octal(header, 124, 12);
    entries.push({
      path: prefix ? `${prefix}/${name}` : name,
      mode: octal(header, 100, 8),
      size,
      mtime: octal(header, 136, 12),
      type: field(header, 156, 1) || "0"
    });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return entries;
}
