function ascii(bytes, start, count) {
  return String.fromCharCode(...bytes.subarray(start, start + count));
}

// WebP is the only accepted upload format. Check the RIFF length and the
// encoded image header, rather than trusting the filename or Content-Type.
export function webpDimensions(bytes) {
  if (bytes.length < 30 || ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 4) !== 'WEBP') return null;
  const declared = (bytes[4] | bytes[5] << 8 | bytes[6] << 16 | bytes[7] << 24) >>> 0;
  if (declared + 8 !== bytes.length) return null;
  const chunk = ascii(bytes, 12, 4);
  const chunkLength = (bytes[16] | bytes[17] << 8 | bytes[18] << 16 | bytes[19] << 24) >>> 0;
  if (chunkLength + 20 + (chunkLength % 2) !== bytes.length) return null;
  // Extended WebP can carry metadata and animation chunks. Canvas-exported
  // still images use the simpler VP8 or VP8L format.
  if (chunk === 'VP8L' && chunkLength >= 5 && bytes[20] === 0x2f) return {
    width: 1 + bytes[21] + ((bytes[22] & 0x3f) << 8),
    height: 1 + (bytes[22] >> 6) + (bytes[23] << 2) + ((bytes[24] & 0x0f) << 10),
  };
  if (chunk === 'VP8 ' && chunkLength >= 10
    && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) return {
    width: (bytes[26] | bytes[27] << 8) & 0x3fff,
    height: (bytes[28] | bytes[29] << 8) & 0x3fff,
  };
  return null;
}
