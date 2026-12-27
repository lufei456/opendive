import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * DSH launches stdio MCP servers from a scrubbed environment. Fill in the
 * graphical-session variables when they are absent so the server still finds
 * the logged-in user's desktop. Explicit values always win.
 */
export function ensureRuntimeEnv() {
  const uid = typeof process.getuid === "function" ? process.getuid() : 1000;
  const runtime = process.env.XDG_RUNTIME_DIR || `/run/user/${uid}`;
  if (!process.env.XDG_RUNTIME_DIR && fs.existsSync(runtime)) {
    process.env.XDG_RUNTIME_DIR = runtime;
  }
  const bus = path.join(runtime, "bus");
  if (!process.env.DBUS_SESSION_BUS_ADDRESS && fs.existsSync(bus)) {
    process.env.DBUS_SESSION_BUS_ADDRESS = `unix:path=${bus}`;
  }
  if (!process.env.DISPLAY) {
    for (let n = 1; n < 64; n += 1) {
      if (fs.existsSync(`/tmp/.X11-unix/X${n}`)) {
        process.env.DISPLAY = `:${n}`;
        break;
      }
    }
  }
  if (!process.env.XDG_SESSION_TYPE) {
    if (process.env.WAYLAND_DISPLAY) process.env.XDG_SESSION_TYPE = "wayland";
    else if (process.env.DISPLAY) process.env.XDG_SESSION_TYPE = "x11";
  }
}

export function cacheDir() {
  const base =
    process.env.OPENDIVE_MCP_CACHE_DIR ||
    path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), ".cache"), "opendive-mcp");
  return base;
}

export function log(...args) {
  console.error("[opendive-mcp]", ...args);
}
