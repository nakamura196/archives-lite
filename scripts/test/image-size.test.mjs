import { test } from "node:test";
import assert from "node:assert/strict";
import { imageSize } from "../lib/image-size.mjs";

function png(w, h) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12);
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}
// SOI, an APPn block of `pad` bytes, then SOF0 (height, width order as in the file).
function jpeg(w, h, pad = 0, sof = 0xc0) {
  const app = Buffer.alloc(4 + pad);
  app[0] = 0xff; app[1] = 0xe1; app.writeUInt16BE(2 + pad, 2);
  const frame = Buffer.alloc(19);
  frame[0] = 0xff; frame[1] = sof; frame.writeUInt16BE(17, 2); frame[4] = 8;
  frame.writeUInt16BE(h, 5); frame.writeUInt16BE(w, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app, frame]);
}

test("PNG", () => assert.deepEqual(imageSize(png(640, 480)), [640, 480]));
test("JPEG", () => assert.deepEqual(imageSize(jpeg(1200, 800)), [1200, 800]));
test("JPEG after a large EXIF block", () => assert.deepEqual(imageSize(jpeg(3000, 2000, 5000)), [3000, 2000]));
test("progressive JPEG (SOF2)", () => assert.deepEqual(imageSize(jpeg(10, 20, 0, 0xc2)), [10, 20]));
test("JPEG cut before its size is null", () => assert.equal(imageSize(jpeg(3000, 2000, 5000).subarray(0, 100)), null));
test("other formats are null", () => assert.equal(imageSize(Buffer.from("GIF89a" + "x".repeat(30))), null));
