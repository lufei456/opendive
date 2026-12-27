/**
 * X11 fallback for the OpenDive Executor contract.
 *
 * OpenDive's PortalExecutor is used when the XDG RemoteDesktop portal is the
 * active backend. On classic GNOME/Xorg sessions Remmina-style portals are not
 * always usable, so this class implements the same move/click/drag/scroll/
 * type/key/launch interface with xdotool and ImageMagick import.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { spawnLaunch } from "../../opendive/dist/src/platform/injector.js";
import { parseChord } from "../../opendive/dist/src/platform/keys.js";

const execFileAsync = promisify(execFile);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const BUTTON = { left: 1, right: 3, middle: 2 };
const KEY_ALIASES = {
  ctrl: "ctrl",
  control: "ctrl",
  control_l: "ctrl",
  primary: "ctrl",
  shift: "shift",
  alt: "alt",
  option: "alt",
  alt_l: "alt",
  super: "super",
  meta: "super",
  win: "super",
  cmd: "super",
  command: "super",
  super_l: "super",
  enter: "Return",
  return: "Return",
  tab: "Tab",
  esc: "Escape",
  escape: "Escape",
  backspace: "BackSpace",
  bksp: "BackSpace",
  delete: "Delete",
  del: "Delete",
  space: "space",
  spacebar: "space",
  insert: "Insert",
  ins: "Insert",
  home: "Home",
  end: "End",
  pageup: "Prior",
  pgup: "Prior",
  prior: "Prior",
  pagedown: "Next",
  pgdn: "Next",
  next: "Next",
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
  arrowup: "Up",
  arrowdown: "Down",
  arrowleft: "Left",
  arrowright: "Right",
  capslock: "Caps_Lock",
  menu: "Menu",
  print: "Print",
  pause: "Pause",
};

const PUNCTUATION_KEYSYMS = {
  "!": "exclam",
  '"': "quotedbl",
  "#": "numbersign",
  $: "dollar",
  "%": "percent",
  "&": "ampersand",
  "'": "apostrophe",
  "(": "parenleft",
  ")": "parenright",
  "*": "asterisk",
  "+": "plus",
  ",": "comma",
  "-": "minus",
  ".": "period",
  "/": "slash",
  ":": "colon",
  ";": "semicolon",
  "<": "less",
  "=": "equal",
  ">": "greater",
  "?": "question",
  "@": "at",
  "[": "bracketleft",
  "\\": "backslash",
  "]": "bracketright",
  "^": "asciicircum",
  _: "underscore",
  "`": "grave",
  "{": "braceleft",
  "|": "bar",
  "}": "braceright",
  "~": "asciitilde",
};

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function keyToken(token) {
  const raw = String(token).trim();
  const lower = raw.toLowerCase();
  if (KEY_ALIASES[lower]) return KEY_ALIASES[lower];
  if (/^f([1-9]|1[0-2])$/.test(lower)) return `F${lower.slice(1)}`;
  if (PUNCTUATION_KEYSYMS[raw]) return PUNCTUATION_KEYSYMS[raw];
  if (raw.length === 1) return raw;
  return raw;
}

function toTicks(value) {
  const n = Math.round(Number(value) || 0);
  if (!n) return 0;
  if (Math.abs(n) <= 25) return n;
  return Math.sign(n) * Math.min(30, Math.max(1, Math.round(Math.abs(n) / 40)));
}

export class X11Executor {
  constructor(shell) {
    this.shell = shell;
  }

  resolve(nx, ny) {
    return {
      x: Math.round((clamp(Number(nx) || 0, 0, 1000) / 1000) * this.shell.width),
      y: Math.round((clamp(Number(ny) || 0, 0, 1000) / 1000) * this.shell.height),
    };
  }

  async move(nx, ny) {
    const p = this.resolve(nx, ny);
    await this.shell.xdo(["mousemove", "--sync", String(p.x), String(p.y)]);
    return { ok: true, detail: `move -> ${p.x},${p.y}` };
  }

  async click(nx, ny, button = "left", count = 1) {
    const p = this.resolve(nx, ny);
    const code = BUTTON[button] || BUTTON.left;
    await this.shell.xdo([
      "mousemove",
      "--sync",
      String(p.x),
      String(p.y),
      "sleep",
      "0.04",
      "click",
      "--repeat",
      String(Math.max(1, count)),
      "--delay",
      "80",
      String(code),
    ]);
    return { ok: true, detail: `${button} click x${count} -> ${p.x},${p.y}` };
  }

  async drag(fromX, fromY, toX, toY) {
    const a = this.resolve(fromX, fromY);
    const b = this.resolve(toX, toY);
    await this.shell.xdo([
      "mousemove",
      "--sync",
      String(a.x),
      String(a.y),
      "mousedown",
      "1",
      "sleep",
      "0.06",
      "mousemove",
      "--sync",
      String(b.x),
      String(b.y),
      "sleep",
      "0.06",
      "mouseup",
      "1",
    ]);
    return { ok: true, detail: `drag ${a.x},${a.y} -> ${b.x},${b.y}` };
  }

  async scroll(nx, ny, dx, dy) {
    if (nx !== undefined && ny !== undefined) await this.move(nx, ny);
    const v = toTicks(dy);
    const h = toTicks(dx);
    if (v !== 0) {
      const button = v > 0 ? 5 : 4;
      await this.shell.xdo(["click", "--repeat", String(Math.abs(v)), "--delay", "12", String(button)]);
    }
    if (h !== 0) {
      const button = h > 0 ? 7 : 6;
      await this.shell.xdo(["click", "--repeat", String(Math.abs(h)), "--delay", "12", String(button)]);
    }
    return { ok: true, detail: `scroll dx=${h} dy=${v}` };
  }

  async type(text) {
    const source = String(text ?? "");
    if (!source) return { ok: true, detail: "typed 0 chars" };
    const lines = source.replace(/\r\n?/g, "\n").split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i]) {
        await this.shell.xdo(["type", "--clearmodifiers", "--delay", "6", "--", lines[i]]);
      }
      if (i < lines.length - 1) await this.shell.xdo(["key", "--clearmodifiers", "Return"]);
    }
    return { ok: true, detail: `typed ${Array.from(source).length} chars` };
  }

  async key(keys) {
    const chord = parseChord(keys);
    const parts = keys
      .flatMap((k) => String(k).split("+"))
      .map((k) => k.trim())
      .filter(Boolean);
    // parseChord validates the chord, including modifier-only and unknown keys.
    const xdoChord = parts.map(keyToken).join("+");
    await this.shell.xdo(["key", "--clearmodifiers", xdoChord]);
    return { ok: true, detail: `key ${chord.label}` };
  }

  async launch(target) {
    return spawnLaunch(target);
  }

  async close() {}
}

export class X11Desktop {
  constructor(display, width, height) {
    this.kind = "x11";
    this.display = display;
    this.width = width;
    this.height = height;
    this.executor = new X11Executor(this);
  }

  async xdo(args, timeoutMs = 10_000) {
    try {
      const { stdout } = await execFileAsync("xdotool", args, {
        env: { ...process.env, DISPLAY: this.display },
        timeout: timeoutMs,
        maxBuffer: 2 * 1024 * 1024,
      });
      return String(stdout || "").trim();
    } catch (err) {
      const stderr = err?.stderr ? `: ${String(err.stderr).trim().slice(0, 300)}` : "";
      throw new Error(`xdotool ${args[0] || ""} failed: ${err instanceof Error ? err.message : String(err)}${stderr}`);
    }
  }

  geometry() {
    return { width: this.width, height: this.height, offsetX: 0, offsetY: 0 };
  }

  async screenshot() {
    try {
      const { stdout } = await execFileAsync("import", ["-window", "root", "jpeg:-"], {
        env: { ...process.env, DISPLAY: this.display },
        timeout: 15_000,
        maxBuffer: 32 * 1024 * 1024,
        encoding: "buffer",
      });
      if (!Buffer.isBuffer(stdout) || stdout.length < 4) throw new Error("ImageMagick returned no image data");
      return stdout;
    } catch (err) {
      const stderr = err?.stderr ? `: ${Buffer.from(err.stderr).toString("utf8").trim().slice(0, 300)}` : "";
      throw new Error(`X11 screenshot failed: ${err instanceof Error ? err.message : String(err)}${stderr}`);
    }
  }

  details() {
    return { display: this.display, width: this.width, height: this.height };
  }

  async close() {}
}

export async function createX11Desktop() {
  const display = process.env.DISPLAY;
  if (!display) throw new Error("no X11 DISPLAY is available");
  let out;
  try {
    const res = await execFileAsync("xdotool", ["getdisplaygeometry"], {
      env: { ...process.env, DISPLAY: display },
      timeout: 5000,
    });
    out = String(res.stdout || "").trim();
  } catch (err) {
    throw new Error(`cannot query X11 display ${display}: ${err instanceof Error ? err.message : String(err)}`);
  }
  const [w, h] = out.split(/\s+/).map(Number);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    throw new Error(`unexpected X11 display geometry: ${JSON.stringify(out)}`);
  }
  return new X11Desktop(display, w, h);
}
