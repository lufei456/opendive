import fs from "node:fs";
import path from "node:path";
import { cacheDir } from "./env.js";

/** Read width/height from a JPEG's SOF marker without decoding pixels. */
export function jpegSize(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error("capture did not return a JPEG");
  }
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    while (i < buf.length && buf[i] === 0xff) i += 1;
    const marker = buf[i];
    i += 1;
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (i + 1 >= buf.length) break;
    const len = buf.readUInt16BE(i);
    if (len < 2) break;
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (i + 7 >= buf.length) break;
      return { height: buf.readUInt16BE(i + 3), width: buf.readUInt16BE(i + 5) };
    }
    i += len;
  }
  throw new Error("could not read JPEG dimensions");
}

/** Keep recent screenshots in a private cache directory for follow-up inspection. */
export async function saveScreenshot(jpeg) {
  const dir = path.join(cacheDir(), "screenshots");
  await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
  await fs.promises.chmod(dir, 0o700).catch(() => {});
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const name = `shot-${stamp}.jpg`;
  const file = path.join(dir, name);
  await fs.promises.writeFile(file, jpeg, { mode: 0o600 });
  // Bound the cache at 30 screenshots; deletions are best-effort.
  try {
    const files = (await fs.promises.readdir(dir)).filter((n) => /^shot-.*\.jpg$/.test(n)).sort();
    for (const old of files.slice(0, Math.max(0, files.length - 30))) {
      await fs.promises.unlink(path.join(dir, old)).catch(() => {});
    }
  } catch {
    /* cache retention is best-effort */
  }
  return file;
}
