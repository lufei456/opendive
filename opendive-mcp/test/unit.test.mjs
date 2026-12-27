import test from "node:test";
import assert from "node:assert/strict";
import { jpegSize } from "../lib/image.js";
import { X11Desktop } from "../lib/x11.js";

function fakeJpeg(width, height) {
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffd8, 0);
  sof.writeUInt16BE(0xffc0, 2);
  sof.writeUInt16BE(17, 4); // segment length
  sof.writeUInt8(8, 6); // precision
  sof.writeUInt16BE(height, 7);
  sof.writeUInt16BE(width, 9);
  sof.writeUInt8(3, 11); // components
  sof.writeUInt16BE(0xffd9, 17);
  return sof;
}

test("jpegSize reads SOF0 dimensions", () => {
  const size = jpegSize(fakeJpeg(1280, 720));
  assert.deepEqual(size, { width: 1280, height: 720 });
});

test("jpegSize rejects non-JPEG data", () => {
  assert.throws(() => jpegSize(Buffer.from("not an image")), /JPEG/);
});

test("X11 normalized coordinates map and clamp over the display", () => {
  const shell = new X11Desktop(":99", 2000, 1000);
  const ex = shell.executor;
  assert.deepEqual(ex.resolve(0, 0), { x: 0, y: 0 });
  assert.deepEqual(ex.resolve(500, 500), { x: 1000, y: 500 });
  assert.deepEqual(ex.resolve(1000, 1000), { x: 2000, y: 1000 });
  assert.deepEqual(ex.resolve(-50, 1500), { x: 0, y: 1000 });
});
