import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { portalCapabilities } from "../../opendive/dist/src/platform/portal.js";
import {
  listInstalledApps,
  spawnLaunch,
} from "../../opendive/dist/src/platform/injector.js";
import { parseLiveLines } from "../../opendive/dist/src/core/liveCommands.js";
import { AtspiBridge } from "../../opendive/dist/src/core/atspiBridge.js";
import {
  atspiHitsToGrid,
  atspiRectToGrid,
  parseAtspiHits,
  parseAtspiMatch,
} from "../../opendive/dist/src/core/targeting.js";
import { jpegSize, saveScreenshot } from "./image.js";
import { createPortalDesktop } from "./portal.js";
import { createX11Desktop } from "./x11.js";
import { log } from "./env.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ATSPI_SCRIPT = path.resolve(__dirname, "../../opendive/native/linux/atspi_find.py");
const VENV_PYTHON = path.resolve(__dirname, "../.venv/bin/python");
const ATSPI_PYTHON =
  process.env.OPENDIVE_MCP_PYTHON || (fs.existsSync(VENV_PYTHON) ? VENV_PYTHON : "python3");

function clampLimit(value, fallback = 20) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(60, Math.max(1, Math.round(n))) : fallback;
}

/**
 * Coordinates the OpenDive portal backend and the X11 fallback, exposes the
 * OpenDive live command grammar, AT-SPI named controls, app discovery and
 * screenshots.
 */
export class Desktop {
  constructor() {
    this._backend = null;
    this._initPromise = null;
    this._atspi = null;
    this._closing = false;
  }

  async _init() {
    const requested = String(process.env.OPENDIVE_MCP_BACKEND || "auto").toLowerCase();
    if (!["auto", "portal", "x11"].includes(requested)) {
      throw new Error(`OPENDIVE_MCP_BACKEND must be auto, portal or x11 (got ${requested})`);
    }
    const sessionType = String(process.env.XDG_SESSION_TYPE || "").toLowerCase();
    const portalSession =
      requested === "portal" ||
      (requested === "auto" &&
        (sessionType === "wayland" || Boolean(process.env.WAYLAND_DISPLAY)));
    if (portalSession) {
      try {
        return await createPortalDesktop();
      } catch (err) {
        if (requested === "portal") throw err;
        log(`portal backend unavailable, trying X11 fallback: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (process.platform !== "linux" && requested !== "x11") {
      throw new Error("only Linux GNOME portals and X11 are supported by this OpenDive MCP wrapper");
    }
    return await createX11Desktop();
  }

  async backend() {
    if (this._backend) return this._backend;
    if (!this._initPromise) {
      this._initPromise = this._init()
        .then((backend) => {
          this._backend = backend;
          return backend;
        })
        .catch((err) => {
          this._initPromise = null;
          throw err;
        });
    }
    return this._initPromise;
  }

  atspi() {
    if (!this._atspi) {
      this._atspi = new AtspiBridge({
        scriptPath: ATSPI_SCRIPT,
        pythonBin: ATSPI_PYTHON,
        timeoutMs: 2500,
        onLog: (line) => log(line),
      });
    }
    return this._atspi;
  }

  async describe() {
    const requested = String(process.env.OPENDIVE_MCP_BACKEND || "auto").toLowerCase();
    const sessionType = String(process.env.XDG_SESSION_TYPE || "").toLowerCase();
    const portal =
      process.platform === "linux"
        ? await portalCapabilities().catch((err) => ({
            error: err instanceof Error ? err.message : String(err),
          }))
        : { unsupported: true };
    const out = {
      server: "opendive-mcp",
      platform: process.platform,
      backendPreference: requested,
      sessionType: sessionType || null,
      display: process.env.DISPLAY || null,
      waylandDisplay: process.env.WAYLAND_DISPLAY || null,
      portal,
    };
    if (this._backend) {
      out.backend = {
        kind: this._backend.kind,
        geometry: this._backend.geometry(),
        details: this._backend.details?.() || {},
      };
    } else {
      out.backend = { kind: "not-started", hint: "call screenshot or act to initialize" };
    }
    return out;
  }

  async capture() {
    const backend = await this.backend();
    const jpeg = await backend.screenshot();
    const size = jpegSize(jpeg);
    const file = await saveScreenshot(jpeg);
    return {
      jpeg,
      width: size.width,
      height: size.height,
      path: file,
      backend: backend.kind,
      geometry: backend.geometry(),
    };
  }

  async resolveTarget(action) {
    const target = String(action.target || "").trim();
    if (!target) throw new Error("named target is empty");
    const backend = await this.backend();
    const response = await this.atspi().request(
      {
        op: "resolve",
        target,
        window: action.window || undefined,
        wayland: Boolean(process.env.WAYLAND_DISPLAY),
      },
      { timeoutMs: 5000 },
    );
    const match = parseAtspiMatch(JSON.stringify(response.match || {}));
    if (!match.ok) {
      throw new Error(
        `AT-SPI could not resolve ${JSON.stringify(target)}${match.error ? `: ${match.error}` : ""}. Call find to list current controls or fall back to screenshot coordinates.`,
      );
    }
    const cell = atspiRectToGrid(
      { x: match.x, y: match.y, width: match.width, height: match.height },
      backend.geometry(),
    );
    if (!cell) throw new Error(`AT-SPI target ${JSON.stringify(target)} is outside the captured screen`);
    return { query: target, x: cell.click_x, y: cell.click_y, box: cell.box, name: match.name || target };
  }

  async executeAction(action) {
    const backend = await this.backend();
    const executor = backend.executor;
    const type = action.type;
    if (action.target && ["click", "double_click", "right_click"].includes(type)) {
      const point = await this.resolveTarget(action);
      const result =
        type === "click"
          ? await executor.click(point.x, point.y, action.button || "left", 1)
          : type === "double_click"
            ? await executor.click(point.x, point.y, "left", 2)
            : await executor.click(point.x, point.y, "right", 1);
      return { result, resolvedTarget: point };
    }
    switch (type) {
      case "move":
        return { result: await executor.move(action.x ?? 0, action.y ?? 0) };
      case "click":
        return {
          result: await executor.click(action.x ?? 0, action.y ?? 0, action.button || "left", 1),
        };
      case "double_click":
        return { result: await executor.click(action.x ?? 0, action.y ?? 0, "left", 2) };
      case "right_click":
        return { result: await executor.click(action.x ?? 0, action.y ?? 0, "right", 1) };
      case "drag":
        return {
          result: await executor.drag(
            action.from_x ?? 0,
            action.from_y ?? 0,
            action.to_x ?? 0,
            action.to_y ?? 0,
          ),
        };
      case "scroll":
        return {
          result: await executor.scroll(action.x, action.y, action.dx ?? 0, action.dy ?? 0),
        };
      case "type":
        return { result: await executor.type(action.text ?? "") };
      case "key":
        return { result: await executor.key(action.keys ?? []) };
      case "launch":
        if (!action.target) throw new Error("launch action has no target");
        return { result: await executor.launch(action.target) };
      default:
        throw new Error(`unsupported action type ${JSON.stringify(type)}`);
    }
  }

  /**
   * Run OpenDive live command lines:
   * click/move/drag/scroll/type/press/open/wait plus click @"Control name".
   */
  async act(lines, { settleMs = 300 } = {}) {
    const { commands, rejected } = parseLiveLines(lines);
    const results = [];
    let ok = rejected.length === 0;
    const started = Date.now();
    const maxSettle = Math.min(5000, Math.max(0, Number(settleMs) || 0));

    if (commands.length === 0) {
      return {
        ok: false,
        executed: 0,
        rejected,
        results,
        elapsedMs: 0,
        error: rejected.length ? "all action lines were rejected by the OpenDive parser" : "no action lines were given",
      };
    }

    for (const command of commands) {
      if (command.kind === "wait") {
        await sleep(command.ms);
        results.push({ kind: "wait", ok: true, ms: command.ms, raw: command.raw });
        continue;
      }
      if (command.kind === "say" || command.kind === "note" || command.kind === "done") {
        const text = command.kind === "done" ? command.summary : command.text;
        results.push({ kind: command.kind, ok: true, text, raw: command.raw });
        if (command.kind === "done") break;
        continue;
      }
      try {
        const { result, resolvedTarget } = await this.executeAction(command.action);
        const record = {
          kind: "action",
          action: command.action.type,
          ok: Boolean(result.ok),
          detail: result.detail || null,
          error: result.error || null,
          raw: command.raw,
        };
        if (resolvedTarget) record.resolvedTarget = resolvedTarget;
        results.push(record);
        if (!result.ok) {
          ok = false;
          break;
        }
      } catch (err) {
        ok = false;
        results.push({
          kind: "action",
          action: command.action.type,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
          raw: command.raw,
        });
        break;
      }
    }
    if (rejected.length) ok = false;
    await sleep(maxSettle);
    return {
      ok,
      executed: results.filter((r) => r.kind !== "say" && r.kind !== "note" && r.kind !== "done").length,
      rejected,
      results,
      elapsedMs: Date.now() - started,
    };
  }

  async find(query = "", limit = 20) {
    const backend = await this.backend();
    const n = clampLimit(limit);
    const q = String(query || "").trim();
    const response = await this.atspi().request(
      q ? { op: "find", target: q, limit: n, wayland: Boolean(process.env.WAYLAND_DISPLAY) } : { op: "list", limit: n, wayland: Boolean(process.env.WAYLAND_DISPLAY) },
      { timeoutMs: 7000 },
    );
    if (!response.ok) throw new Error(response.error || "AT-SPI lookup failed");
    const hits = parseAtspiHits(JSON.stringify(response.hits || []));
    const controls = atspiHitsToGrid(hits, backend.geometry()).map((hit) => ({
      n: hit.n,
      name: hit.name,
      role: hit.role,
      x: hit.click_x,
      y: hit.click_y,
      box: hit.box,
      window: hit.window,
      control: hit.control,
    }));
    const out = { backend: backend.kind, query: q || null, count: controls.length, controls };
    if (controls.length === 0) {
      out.note =
        "No AT-SPI controls matched. The active app may not expose an accessibility tree, or GNOME toolkit accessibility is off. Use screenshot with normalized coordinates instead.";
    }
    return out;
  }

  async apps(query = "", limit = 30) {
    const n = clampLimit(limit, 30);
    const result = listInstalledApps(String(query || "")).slice(0, n);
    return { query: String(query || ""), count: result.length, apps: result };
  }

  async open(target) {
    return spawnLaunch(String(target || "").trim());
  }

  async close() {
    this._closing = true;
    try {
      this._atspi?.shutdown();
    } catch {
      /* ignore */
    }
    const backend = this._backend;
    this._backend = null;
    this._initPromise = null;
    if (backend) await backend.close().catch(() => {});
  }
}
