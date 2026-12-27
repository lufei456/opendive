"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const node_events_1 = require("node:events");
const atspiBridge_1 = require("../src/core/atspiBridge");
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
class FakeChild extends node_events_1.EventEmitter {
    pid;
    written = [];
    signals = [];
    stdout = new node_events_1.EventEmitter();
    stderr = new node_events_1.EventEmitter();
    stdin = {
        write: (chunk) => {
            this.written.push(chunk);
            return true;
        },
        end: () => {
            this.closed = true;
        },
    };
    closed = false;
    exited = false;
    constructor(pid = 1000) {
        super();
        this.pid = pid;
    }
    kill(signal = "SIGTERM") {
        this.signals.push(signal);
        this.closed = true;
        return true;
    }
    emitData(message) {
        this.stdout.emit("data", Buffer.from(JSON.stringify(message) + "\n"));
    }
    sendRaw(chunk) {
        this.stdout.emit("data", Buffer.from(chunk));
    }
    exit(code = 0) {
        if (this.exited)
            return;
        this.exited = true;
        this.emit("exit", code, null);
    }
}
function makeBridge(options = {}) {
    const children = [];
    const spawnFn = options.spawnFn ??
        (() => {
            const child = new FakeChild(2000 + children.length);
            children.push(child);
            return child;
        });
    const bridge = new atspiBridge_1.AtspiBridge({
        scriptPath: "/fake/atspi_find.py",
        spawnFn,
        timeoutMs: options.timeoutMs ?? 150,
        restartBaseMs: options.restartBaseMs ?? 5,
        restartMaxMs: options.restartMaxMs ?? 40,
        stableMs: options.stableMs ?? 500,
        killGraceMs: options.killGraceMs ?? 20,
        onLog: options.onLog,
    });
    return { bridge, children };
}
(0, node_test_1.test)("atspi bridge: JSON line decoder handles splits, batches and malformed lines", () => {
    const decoder = new atspiBridge_1.JsonLineDecoder();
    strict_1.default.deepEqual(decoder.push('{"id":1,"ok":true}\n{"id":2'), [
        { id: 1, ok: true },
    ]);
    strict_1.default.deepEqual(decoder.push(',"ok":false}\nnot json\n[1,2]\n'), [{ id: 2, ok: false }]);
    strict_1.default.deepEqual(decoder.push(""), []);
    strict_1.default.deepEqual(decoder.push('{"id":3,"ok":true}\n'), [{ id: 3, ok: true }]);
    decoder.reset();
    strict_1.default.deepEqual(decoder.push('{"id":4,"ok":true}\n'), [{ id: 4, ok: true }]);
});
(0, node_test_1.test)("atspi bridge: restart delay grows exponentially and caps", () => {
    strict_1.default.equal((0, atspiBridge_1.bridgeRestartDelay)(0, 100, 5000), 100);
    strict_1.default.equal((0, atspiBridge_1.bridgeRestartDelay)(1, 100, 5000), 200);
    strict_1.default.equal((0, atspiBridge_1.bridgeRestartDelay)(3, 100, 5000), 800);
    strict_1.default.equal((0, atspiBridge_1.bridgeRestartDelay)(9, 100, 5000), 5000);
    strict_1.default.equal((0, atspiBridge_1.bridgeRestartDelay)(-2, 100, 5000), 100);
});
(0, node_test_1.test)("atspi bridge: frames newline JSON requests and resolves replies by id", async () => {
    const { bridge, children } = makeBridge();
    const pending = bridge.request({ op: "find", target: "Open", pid: 42, wayland: true });
    strict_1.default.equal(children.length, 1);
    const child = children[0];
    strict_1.default.equal(child.written.length, 1);
    strict_1.default.ok(child.written[0].endsWith("\n"));
    const request = JSON.parse(child.written[0].trim());
    strict_1.default.deepEqual(request, { id: 1, op: "find", target: "Open", pid: 42, wayland: true });
    child.emitData({ id: request.id, ok: true, hits: [{ name: "Open" }] });
    const response = await pending;
    strict_1.default.equal(response.ok, true);
    strict_1.default.deepEqual(response.hits, [{ name: "Open" }]);
    strict_1.default.equal(bridge.pendingCount, 0);
    const second = bridge.request({ op: "apps" });
    const request2 = JSON.parse(children[0].written[1].trim());
    strict_1.default.equal(request2.id, 2);
    child.emitData({ id: 2, ok: true, apps: [{ pid: 1, name: "Chrome" }] });
    strict_1.default.deepEqual((await second).apps, [{ pid: 1, name: "Chrome" }]);
    // Responses for unknown ids are ignored without breaking the stream.
    child.emitData({ id: 99, ok: true });
    strict_1.default.equal(bridge.pendingCount, 0);
    bridge.shutdown();
});
(0, node_test_1.test)("atspi bridge: a per-request timeout rejects and restarts the helper", async () => {
    const { bridge, children } = makeBridge({ timeoutMs: 30, restartBaseMs: 5 });
    const pending = bridge.request({ op: "find", target: "slow" });
    await strict_1.default.rejects(pending, (err) => {
        strict_1.default.ok(err instanceof atspiBridge_1.AtspiBridgeError);
        strict_1.default.equal(err.code, "timeout");
        return true;
    });
    strict_1.default.equal(bridge.pendingCount, 0);
    strict_1.default.deepEqual(children[0].signals, ["SIGTERM"]);
    // The timed-out helper is replaced without a manual retry.
    await sleep(40);
    const retry = bridge.request({ op: "find", target: "fast" });
    strict_1.default.equal(children.length, 2);
    const request = JSON.parse(children[1].written[0].trim());
    children[1].emitData({ id: request.id, ok: true, hits: [] });
    strict_1.default.equal((await retry).ok, true);
    bridge.shutdown();
});
(0, node_test_1.test)("atspi bridge: aborted requests reject without killing the helper", async () => {
    const { bridge, children } = makeBridge();
    const controller = new AbortController();
    const pending = bridge.request({ op: "resolve", target: "Save" }, { signal: controller.signal });
    controller.abort();
    await strict_1.default.rejects(pending, (err) => {
        strict_1.default.ok(err instanceof atspiBridge_1.AtspiBridgeError);
        strict_1.default.equal(err.code, "aborted");
        return true;
    });
    strict_1.default.equal(bridge.pendingCount, 0);
    strict_1.default.deepEqual(children[0].signals, []);
    // A later request still works on the same child.
    const next = bridge.request({ op: "matches", window: "w", control: "c" });
    const request = JSON.parse(children[0].written[1].trim());
    children[0].emitData({ id: request.id, ok: true, match: { ok: true, x: 1, y: 2, width: 3, height: 4 } });
    strict_1.default.equal((await next).ok, true);
    bridge.shutdown();
});
(0, node_test_1.test)("atspi bridge: an exit rejects pending work and restarts with backoff", async () => {
    const { bridge, children } = makeBridge({ restartBaseMs: 5 });
    const pending = bridge.request({ op: "find", target: "Open" });
    children[0].exit(1);
    await strict_1.default.rejects(pending, (err) => {
        strict_1.default.ok(err instanceof atspiBridge_1.AtspiBridgeError);
        strict_1.default.equal(err.code, "exited");
        return true;
    });
    strict_1.default.equal(children.length, 1);
    await sleep(30);
    strict_1.default.equal(children.length, 2);
    const retry = bridge.request({ op: "list" });
    const request = JSON.parse(children[1].written[0].trim());
    children[1].emitData({ id: request.id, ok: true, hits: [] });
    strict_1.default.equal((await retry).ok, true);
    bridge.shutdown();
});
(0, node_test_1.test)("atspi bridge: spawn errors fall back to retries and shutdown stops them", async () => {
    let attempts = 0;
    const logs = [];
    const spawnFn = () => {
        attempts += 1;
        throw new Error("python3 missing");
    };
    const { bridge } = makeBridge({ spawnFn, restartBaseMs: 5, restartMaxMs: 10, onLog: (line) => logs.push(line) });
    await strict_1.default.rejects(bridge.request({ op: "apps" }), (err) => {
        strict_1.default.ok(err instanceof atspiBridge_1.AtspiBridgeError);
        strict_1.default.equal(err.code, "spawn");
        return true;
    });
    await sleep(40);
    strict_1.default.ok(attempts >= 2, "the bridge should retry after a spawn failure");
    bridge.shutdown();
    const before = attempts;
    await sleep(40);
    strict_1.default.equal(attempts, before, "shutdown must stop automatic restarts");
    strict_1.default.ok(logs.some((line) => line.includes("spawn failed")));
});
(0, node_test_1.test)("atspi bridge: shutdown rejects pending requests and terminates the child", async () => {
    const { bridge, children } = makeBridge();
    const pending = bridge.request({ op: "find", target: "Open" });
    strict_1.default.equal(bridge.running, true);
    bridge.shutdown();
    await strict_1.default.rejects(pending, (err) => {
        strict_1.default.ok(err instanceof atspiBridge_1.AtspiBridgeError);
        strict_1.default.equal(err.code, "shutdown");
        return true;
    });
    strict_1.default.equal(children[0].closed, true);
    strict_1.default.deepEqual(children[0].signals, ["SIGTERM"]);
    strict_1.default.equal(bridge.running, false);
    strict_1.default.equal(bridge.pendingCount, 0);
});
