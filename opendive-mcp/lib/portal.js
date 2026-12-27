/**
 * OpenDive's native backend: combined XDG ScreenCast + RemoteDesktop portal,
 * GStreamer PipeWire frame capture, and PortalExecutor input injection.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PortalSession } from "../../opendive/dist/src/platform/portal.js";
import { FrameBus, GstPipeWireCapture } from "../../opendive/dist/src/platform/capture.js";
import { PortalExecutor } from "../../opendive/dist/src/platform/injector.js";
import { log } from "./env.js";

function restoreTokenPath() {
  return path.join(os.homedir(), ".config", "opendive-mcp", "portal-session.json");
}

function readRestoreToken() {
  try {
    const data = JSON.parse(fs.readFileSync(restoreTokenPath(), "utf8"));
    return typeof data.restoreToken === "string" && data.restoreToken ? data.restoreToken : undefined;
  } catch {
    return undefined;
  }
}

function saveRestoreToken(token) {
  if (!token) return;
  try {
    const file = restoreTokenPath();
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, JSON.stringify({ restoreToken: token }), { mode: 0o600 });
  } catch (err) {
    log(`could not save portal restore token: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export class PortalDesktop {
  constructor({ portal, capture, bus, frame, width, height, executor, stages }) {
    this.kind = "portal";
    this.portal = portal;
    this.capture = capture;
    this.bus = bus;
    this.latest = frame;
    this.width = width;
    this.height = height;
    this.executor = executor;
    this.stages = stages;
    this.closed = false;
    this.captureError = "";
  }

  geometry() {
    return {
      width: this.width,
      height: this.height,
      offsetX: this.portal.stream.positionX || 0,
      offsetY: this.portal.stream.positionY || 0,
    };
  }

  async screenshot() {
    if (this.closed) throw new Error("portal desktop session is closed");
    const stats = this.capture.stats();
    if (!stats.running && this.captureError) {
      throw new Error(`OpenDive portal capture stopped: ${this.captureError.slice(-500)}`);
    }
    let frame = this.bus.latest() || this.latest;
    if (!frame) frame = await this.bus.waitForNext(null, 5000);
    if (!frame) throw new Error(`OpenDive portal did not produce a frame. ${this.capture.stats().stderrTail || ""}`);
    this.latest = frame;
    return frame.jpeg;
  }

  details() {
    return {
      nodeId: this.portal.stream.nodeId,
      logicalWidth: this.width,
      logicalHeight: this.height,
      positionX: this.portal.stream.positionX || 0,
      positionY: this.portal.stream.positionY || 0,
      devices: this.portal.devices,
      capture: this.capture.stats(),
      stages: this.stages,
    };
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    await this.capture.stop().catch(() => {});
    await this.portal.close().catch(() => {});
  }
}

export async function createPortalDesktop() {
  const stages = [];
  const restoreToken = readRestoreToken();
  let portal;
  try {
    portal = await PortalSession.open({
      persist: true,
      restoreToken,
      startTimeoutMs: 120_000,
      onStage: (stage) => {
        stages.push(stage);
        log(`portal stage: ${stage}`);
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`OpenDive portal session failed: ${message}`);
  }
  saveRestoreToken(portal.restoreToken);

  const logicalWidth = portal.stream.width || 1920;
  const logicalHeight = portal.stream.height || 1080;
  const maxDim = Math.max(640, Number(process.env.OPENDIVE_MCP_PORTAL_MAX_DIM) || 1600);
  const scale = Math.min(1, maxDim / Math.max(logicalWidth, logicalHeight));
  const width = Math.max(2, Math.round((logicalWidth * scale) / 2) * 2);
  const height = Math.max(2, Math.round((logicalHeight * scale) / 2) * 2);
  const bus = new FrameBus(3);
  let captureError = "";
  let desktop;
  const capture = new GstPipeWireCapture({
    nodeId: portal.stream.nodeId,
    width,
    height,
    fps: 4,
    jpegQuality: 82,
    bus,
    logicalWidth,
    logicalHeight,
    onLog: (line) => log(`gst: ${line}`),
    onExit: (code, stderrTail) => {
      captureError = `exit=${code ?? "?"} ${stderrTail || ""}`;
      if (desktop && !desktop.closed) desktop.captureError = captureError;
      log(`OpenDive capture exited: ${captureError.slice(-1000)}`);
    },
  });
  capture.start();
  const frame = await bus.waitForNext(null, 20_000);
  if (!frame) {
    const tail = capture.stats().stderrTail || "";
    await capture.stop().catch(() => {});
    await portal.close().catch(() => {});
    throw new Error(`OpenDive portal capture produced no frames: ${tail.slice(-1000)}`);
  }
  const executor = new PortalExecutor(portal, { logicalWidth, logicalHeight });
  desktop = new PortalDesktop({
    portal,
    capture,
    bus,
    frame,
    width: logicalWidth,
    height: logicalHeight,
    executor,
    stages,
  });
  log(`portal backend ready: ${logicalWidth}x${logicalHeight}, capture ${width}x${height}`);
  return desktop;
}
