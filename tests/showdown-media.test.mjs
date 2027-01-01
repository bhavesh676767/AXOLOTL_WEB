import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webpDimensions } from '../supabase/functions/showdown-media/webp.js';

function image(width, height) {
  const bytes = new Uint8Array(30);
  const put = (offset, text) => [...text].forEach((letter, index) => { bytes[offset + index] = letter.charCodeAt(0); });
  put(0, 'RIFF'); put(8, 'WEBP'); put(12, 'VP8 ');
  bytes[4] = 22; bytes[16] = 10;
  bytes.set([0x9d, 0x01, 0x2a], 23);
  bytes[26] = width & 255; bytes[27] = width >> 8;
  bytes[28] = height & 255; bytes[29] = height >> 8;
  return bytes;
}

test('accepts a well-formed still-image WebP header', () => {
  assert.deepEqual(webpDimensions(image(1200, 675)), { width: 1200, height: 675 });
});

test('rejects disguised, truncated, padded, and extended image payloads', () => {
  const disguised = image(1200, 675); disguised[0] = 0;
  assert.equal(webpDimensions(disguised), null);
  assert.equal(webpDimensions(image(1200, 675).subarray(0, 26)), null);
  const padded = new Uint8Array(32); padded.set(image(1200, 675)); padded[4] = 24;
  assert.equal(webpDimensions(padded), null);
  const extended = image(1200, 675); extended.set([86, 80, 56, 88], 12);
  assert.equal(webpDimensions(extended), null);
});
