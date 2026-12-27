"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const vm = __importStar(require("node:vm"));
const capture_1 = require("../src/platform/capture");
const injector_1 = require("../src/platform/injector");
const native_1 = require("../src/platform/native");
const keys_1 = require("../src/platform/keys");
const policy_1 = require("../src/core/policy");
const frameDiff_1 = require("../src/core/frameDiff");
const liveCommands_1 = require("../src/core/liveCommands");
const session_1 = require("../src/core/session");
const config_1 = require("../src/config");
function makeFrame(id = 1) {
    return { id, jpeg: Buffer.from([0xff, 0xd8, 0xff, 0xd9]), width: 200, height: 100, capturedAt: Date.now() };
}
class CountingFrames {
    id = 0;
    current = makeFrame(0);
    latest() {
        return this.current;
    }
    async waitForNext(_afterId) {
        this.id += 1;
        this.current = makeFrame(this.id);
        return this.current;
    }
    set(frame) {
        this.current = frame;
    }
}
class ScriptedActor {
    script;
    name = "scripted";
    calls = [];
    index = 0;
    constructor(script) {
        this.script = script;
    }
    async decide(req) {
        this.calls.push(req);
        const action = this.script[Math.min(this.index, this.script.length - 1)] ?? { type: "done" };
        this.index += 1;
        return { action, ttftMs: 12, totalMs: 34, model: "scripted" };
    }
}
function baseUi(approved = true) {
    const states = [];
    const confirms = [];
    const annotated = [];
    const dones = [];
    return {
        states,
        confirms,
        annotated,
        dones,
        status: (s) => states.push(s),
        confirm: async (q) => {
            confirms.push(q);
            return approved;
        },
        annotate: (a) => annotated.push(a),
        done: (s) => dones.push(s),
    };
}
(0, node_test_1.test)("keys: chars, chords, errors", () => {
    strict_1.default.equal((0, keys_1.charToKeysym)("a"), 0x61);
    strict_1.default.equal((0, keys_1.charToKeysym)("A"), 0x41);
    strict_1.default.equal((0, keys_1.charToKeysym)("!"), 0x21);
    strict_1.default.equal((0, keys_1.charToKeysym)("\n"), 0xff0d);
    strict_1.default.deepEqual((0, keys_1.textToKeysyms)("Hi!"), [0x48, 0x69, 0x21]);
    strict_1.default.throws(() => (0, keys_1.charToKeysym)("é"), keys_1.KeyError);
    const chord = (0, keys_1.parseChord)(["ctrl", "shift", "t"]);
    strict_1.default.deepEqual(chord.modifiers, [0xffe3, 0xffe1]);
    strict_1.default.deepEqual(chord.keys, [0x74]);
    strict_1.default.equal(chord.label, "ctrl+shift+t");
    strict_1.default.deepEqual((0, keys_1.parseChord)(["ctrl+l"]).keys, [0x6c]);
    strict_1.default.throws(() => (0, keys_1.parseChord)([]), keys_1.KeyError);
    strict_1.default.throws(() => (0, keys_1.parseChord)(["ctrl"]), keys_1.KeyError);
    strict_1.default.throws(() => (0, keys_1.parseChord)(["hyper", "x"]), keys_1.KeyError);
});
(0, node_test_1.test)("capture: extractJpegs handles split and concatenated frames", () => {
    const a = Buffer.from([0xff, 0xd8, 0x01, 0x02, 0xff, 0xd9]);
    const b = Buffer.from([0xff, 0xd8, 0xaa, 0xbb, 0xcc, 0xff, 0xd9]);
    const out = [];
    let carry = (0, capture_1.extractJpegs)(Buffer.concat([a, b.subarray(0, 3)]), (j) => out.push(j));
    strict_1.default.equal(out.length, 1);
    strict_1.default.deepEqual(out[0], a);
    carry = (0, capture_1.extractJpegs)(Buffer.concat([carry, b.subarray(3)]), (j) => out.push(j));
    strict_1.default.equal(out.length, 2);
    strict_1.default.deepEqual(out[1], b);
    strict_1.default.equal(carry.length, 0);
    const junk = [];
    const rest = (0, capture_1.extractJpegs)(Buffer.from([0x00, 0x11, 0xff]), (j) => junk.push(j));
    strict_1.default.equal(junk.length, 0);
    strict_1.default.deepEqual([...rest], [0xff]);
});
(0, node_test_1.test)("capture: FrameBus latest + waitForNext", async () => {
    const bus = new capture_1.FrameBus(2);
    strict_1.default.equal(bus.latest(), null);
    const waiter = bus.waitForNext(null, 500);
    const f1 = bus.push(Buffer.from([0xff, 0xd8, 1, 0xff, 0xd9]), 200, 100, { width: 400, height: 200 });
    strict_1.default.equal((await waiter)?.id, f1.id);
    strict_1.default.equal(bus.latest()?.logicalWidth, 400);
    strict_1.default.equal(await bus.waitForNext(999, 30), null);
    const bus2 = new capture_1.FrameBus(2);
    bus2.push(Buffer.from("a"), 1, 1);
    bus2.push(Buffer.from("b"), 1, 1);
    bus2.push(Buffer.from("c"), 1, 1);
    bus2.push(Buffer.from("d"), 1, 1);
    strict_1.default.equal(bus2.latest()?.id, 4);
    strict_1.default.equal(bus2.stats().frames, 4);
});
(0, node_test_1.test)("capture: GstPipeWireCapture pipeline args", () => {
    const bus = new capture_1.FrameBus();
    const cap = new capture_1.GstPipeWireCapture({ nodeId: 42, bus, width: 1280, height: 800, fps: 4, jpegQuality: 75 });
    const args = cap.pipelineArgs();
    strict_1.default.equal(args[0], "-q");
    strict_1.default.equal(args[1], "pipewiresrc");
    strict_1.default.ok(args.includes("path=42"));
    strict_1.default.ok(args.includes("video/x-raw,width=1280,height=800,framerate=4/1"));
    strict_1.default.ok(args.includes("jpeg quality=75") || args.includes("quality=75"));
    strict_1.default.equal(args[args.length - 1], "fd=1");
});
(0, node_test_1.test)("injector: launch mapping + coordinate resolution", () => {
    // URLs use the desktop's default handler instead of a hardcoded browser.
    strict_1.default.deepEqual((0, injector_1.launchCommand)("https://example.com"), { cmd: "xdg-open", args: ["https://example.com"] });
    strict_1.default.deepEqual((0, injector_1.launchCommand)("example.com"), { cmd: "xdg-open", args: ["https://example.com"] });
    strict_1.default.equal((0, injector_1.launchCommand)("some-uninstalled-app-id").cmd, "gtk-launch");
    strict_1.default.throws(() => (0, injector_1.launchCommand)("rm -rf /"));
    const fakePortal = { stream: { width: 1920, height: 1080 } };
    const exec = new injector_1.PortalExecutor(fakePortal);
    strict_1.default.deepEqual(exec.resolve(500, 500), { x: 960, y: 540 });
    strict_1.default.deepEqual(exec.resolve(2000, -50), { x: 1920, y: 0 });
});
(0, node_test_1.test)("renderer scripts: bar, overlay, and landing page parse without syntax errors", () => {
    const files = [
        "../../src/electron/renderer/bar.js",
        "../../src/electron/renderer/overlay.js",
        "../../src/electron/renderer/settings.js",
        "../../site/assets/main.js",
    ];
    for (const rel of files) {
        const file = path.resolve(__dirname, rel);
        const source = fs.readFileSync(file, "utf8");
        strict_1.default.doesNotThrow(() => new vm.Script(source, { filename: file }), `${rel} should parse`);
    }
});
(0, node_test_1.test)("native: coordinate mapping and cross-platform launch commands", () => {
    strict_1.default.deepEqual((0, native_1.resolveNativePoint)(500, 500, 1920, 1080), { x: 960, y: 540 });
    strict_1.default.deepEqual((0, native_1.resolveNativePoint)(2000, -50, 1920, 1080), { x: 1920, y: 0 });
    strict_1.default.deepEqual((0, native_1.resolveNativePoint)(Number.NaN, 10, 1000, 500), { x: 0, y: 5 });
    strict_1.default.deepEqual((0, native_1.nativeLaunchCommand)("darwin", "https://example.com"), { bin: "open", args: ["https://example.com"] });
    strict_1.default.deepEqual((0, native_1.nativeLaunchCommand)("darwin", "chrome"), { bin: "open", args: ["-a", "Google Chrome"] });
    strict_1.default.deepEqual((0, native_1.nativeLaunchCommand)("win32", "example.com"), { bin: "rundll32", args: ["url.dll,FileProtocolHandler", "https://example.com"] });
    strict_1.default.deepEqual((0, native_1.nativeLaunchCommand)("win32", "text editor"), { bin: "cmd", args: ["/c", "start", "", "notepad"] });
    strict_1.default.throws(() => (0, native_1.nativeLaunchCommand)("win32", "rm -rf /"));
    strict_1.default.throws(() => (0, native_1.nativeLaunchCommand)("freebsd", "chrome"));
});
(0, node_test_1.test)("policy: confirmation rules + local commands", () => {
    const typed = [
        { action: { type: "launch", target: "https://mail.google.com" }, ok: true },
        { action: { type: "type", text: "Hello Andrew" }, ok: true },
    ];
    strict_1.default.equal((0, policy_1.requiresConfirmation)({ type: "key", keys: ["enter"] }, "send an email to Andrew", typed), true);
    strict_1.default.equal((0, policy_1.requiresConfirmation)({ type: "key", keys: ["enter"] }, "open example.com and search", typed), false);
    strict_1.default.equal((0, policy_1.requiresConfirmation)({ type: "click", x: 10, y: 10 }, "delete the draft", typed), true);
    strict_1.default.equal((0, policy_1.requiresConfirmation)({ type: "click", x: 10, y: 10 }, "open the page", typed), false);
    strict_1.default.equal((0, policy_1.requiresConfirmation)({ type: "type", text: "rm -rf /tmp/x" }, "anything", []), true);
    strict_1.default.equal((0, policy_1.requiresConfirmation)({ type: "type", text: "hello" }, "anything", []), false);
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("type Hello, world!")?.action, { type: "type", text: "Hello, world!" });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("label Ship it")?.action, { type: "annotate", text: "Ship it", x: 500, y: 400, color: "#c8ff4d" });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("open chrome")?.action, { type: "launch", target: "chrome" });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("open https://example.com")?.action, { type: "launch", target: "https://example.com" });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("open example.com")?.action, { type: "launch", target: "example.com" });
    // Voice transcripts often include punctuation, filler words, or mixed case.
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("Open Calculator.")?.action, { type: "launch", target: "calculator" });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("Hey Opendive, can you open Calculator please?")?.action, { type: "launch", target: "calculator" });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("open the calculator")?.action, { type: "launch", target: "calculator" });
    // Unknown app names still resolve locally against installed desktop entries.
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("open spotify")?.action, { type: "launch", target: "spotify" });
    strict_1.default.equal((0, policy_1.parseLocalCommand)("open calculator and press 2"), null);
    const calc = (0, injector_1.launchCommand)("calculator");
    strict_1.default.ok(calc.cmd.length > 0);
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("press ctrl + l")?.action, { type: "key", keys: ["ctrl", "l"] });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("scroll down 5")?.action, { type: "scroll", dy: 5 });
    strict_1.default.equal((0, policy_1.parseLocalCommand)("find the settings page and enable dark mode"), null);
});
(0, node_test_1.test)("policy: assessRisk heuristic catches consequential actions without one exact keyword", () => {
    const typed = [
        { action: { type: "launch", target: "https://mail.example" }, ok: true },
        { action: { type: "type", text: "Running late, see you soon" }, ok: true },
    ];
    // "reply" is messaging intent even without send/submit wording.
    const replyEnter = (0, policy_1.assessRisk)({ type: "key", keys: ["enter"] }, "reply to Sam", typed);
    strict_1.default.equal(replyEnter.risky, true);
    strict_1.default.equal(replyEnter.kind, "risky-enter");
    strict_1.default.match(replyEnter.question, /press enter/i);
    strict_1.default.match(replyEnter.question, /Running late/i);
    strict_1.default.equal((0, policy_1.requiresConfirmation)({ type: "key", keys: ["enter"] }, "reply to Sam", typed), true);
    // Typed content itself can carry the risky intent.
    const typedRisk = [{ action: { type: "type", text: "delete all items" }, ok: true }];
    strict_1.default.equal((0, policy_1.assessRisk)({ type: "key", keys: ["return"] }, "finish the form", typedRisk).risky, true);
    // Clicking a Send target after typing is consequential even if the task is neutral.
    const sendClick = (0, policy_1.assessRisk)({ type: "click", x: 820, y: 760, target: "Send" }, "finish the form", typed);
    strict_1.default.equal(sendClick.risky, true);
    strict_1.default.equal(sendClick.kind, "risky-click");
    strict_1.default.match(sendClick.question, /Send/i);
    // Destructive shell commands still gate typing.
    strict_1.default.equal((0, policy_1.assessRisk)({ type: "type", text: "sudo rm -rf /" }, "anything", []).kind, "dangerous-command");
    strict_1.default.match((0, policy_1.confirmationQuestion)({ type: "type", text: "sudo rm -rf /" }, "anything", []), /sudo rm -rf/);
    // Closing chords are gated when the task is about closing or otherwise risky.
    strict_1.default.equal((0, policy_1.assessRisk)({ type: "key", keys: ["ctrl", "w"] }, "close the tab", []).risky, true);
    strict_1.default.equal((0, policy_1.assessRisk)({ type: "key", keys: ["alt", "F4"] }, "delete the draft", []).risky, true);
    strict_1.default.equal((0, policy_1.assessRisk)({ type: "key", keys: ["ctrl", "w"] }, "open example.com and search", []).risky, false);
    // Existing neutral paths stay unguarded, and questions stay concise.
    strict_1.default.equal((0, policy_1.assessRisk)({ type: "key", keys: ["enter"] }, "open example.com and search", typed).risky, false);
    strict_1.default.equal((0, policy_1.assessRisk)({ type: "click", x: 10, y: 10 }, "open the page", typed).risky, false);
    const question = (0, policy_1.confirmationQuestion)({ type: "click", x: 10, y: 10 }, "delete the draft", typed);
    strict_1.default.ok(question.includes("click at (10, 10)"));
    strict_1.default.ok(!question.includes("\u2014"));
});
(0, node_test_1.test)("policy: built-in local voice commands for tabs, zoom, scroll, press and type", () => {
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("next tab")?.action, { type: "key", keys: ["ctrl", "tab"] });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("Hey Opendive, switch to the previous tab please.")?.action, {
        type: "key",
        keys: ["ctrl", "shift", "tab"],
    });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("prev tab")?.action, { type: "key", keys: ["ctrl", "shift", "tab"] });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("zoom in")?.action, { type: "key", keys: ["ctrl", "plus"] });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("zoom out.")?.action, { type: "key", keys: ["ctrl", "minus"] });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("reset zoom")?.action, { type: "key", keys: ["ctrl", "0"] });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("scroll up")?.action, { type: "scroll", dy: -3 });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("scroll down 8")?.action, { type: "scroll", dy: 8 });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("press enter")?.action, { type: "key", keys: ["enter"] });
    strict_1.default.equal((0, policy_1.parseLocalCommand)("next tab and open mail"), null);
});
(0, node_test_1.test)("session: execute scripted actions, annotate, wait, done", async () => {
    const frames = new CountingFrames();
    const actor = new ScriptedActor([
        { type: "click", x: 100, y: 200 },
        { type: "type", text: "hello" },
        { type: "annotate", text: "here", x: 10, y: 20 },
        { type: "wait", ms: 5 },
        { type: "done", summary: "All set" },
    ]);
    const executor = new injector_1.VirtualExecutor();
    const ui = baseUi();
    const session = new session_1.AgentSession({
        actor,
        executor,
        frames,
        ui,
        confirm: false,
        localCommands: false,
        settleMs: 0,
    });
    const result = await session.run("do the thing");
    strict_1.default.equal(result.ok, true);
    strict_1.default.equal(result.decision, "done");
    strict_1.default.equal(result.steps, 5);
    strict_1.default.equal(actor.calls.length, 5);
    strict_1.default.equal(executor.actions.length, 2);
    strict_1.default.equal(ui.annotated.length, 1);
    strict_1.default.equal(ui.dones.at(-1), "All set");
    strict_1.default.ok(ui.states.includes("working"));
    // Frames passed to later model calls are newer than the initial one.
    const ids = actor.calls.map((c) => c.frame.id);
    strict_1.default.ok(ids[ids.length - 1] >= ids[0]);
});
(0, node_test_1.test)("session: local commands skip the model", async () => {
    const frames = new CountingFrames();
    const actor = new ScriptedActor([{ type: "done" }]);
    const executor = new injector_1.VirtualExecutor();
    const ui = baseUi();
    const session = new session_1.AgentSession({
        actor,
        executor,
        frames,
        ui,
        confirm: false,
        localCommands: true,
        settleMs: 0,
    });
    const result = await session.run("type hello from local");
    strict_1.default.equal(result.ok, true);
    strict_1.default.equal(result.reason, "local");
    strict_1.default.equal(actor.calls.length, 0);
    strict_1.default.deepEqual(executor.actions, [{ type: "type", text: "hello from local" }]);
    strict_1.default.equal(ui.dones.at(-1), "Typed 16 characters.");
});
(0, node_test_1.test)("session: delegate/legacy coordinate review runs through AgentSession confirm", async () => {
    const frames = new CountingFrames();
    const actor = new ScriptedActor([
        { type: "click", x: 900, y: 900 },
        { type: "click", x: 500, y: 500 },
        { type: "done", summary: "ok" },
    ]);
    const executor = new injector_1.VirtualExecutor();
    const ui = baseUi(true);
    let reviews = 0;
    const session = new session_1.AgentSession({
        actor,
        executor,
        frames,
        ui,
        confirm: true,
        localCommands: false,
        settleMs: 0,
        maxSteps: 6,
        coordinateReview: async () => {
            reviews += 1;
            return [{ box: [460, 460, 540, 540] }];
        },
    });
    const res = await session.run("open the page");
    strict_1.default.equal(res.decision, "done");
    strict_1.default.equal(reviews, 2);
    strict_1.default.equal(ui.confirms.length, 1);
    strict_1.default.match(ui.confirms[0], /no accessible control/i);
    strict_1.default.equal(executor.actions.filter((a) => a.type === "click").length, 2);
    // Risky context still gates even when AT-SPI exposes no controls.
    const frames2 = new CountingFrames();
    const actor2 = new ScriptedActor([
        { type: "click", x: 300, y: 300 },
        { type: "done", summary: "done" },
    ]);
    const ui2 = baseUi(true);
    const session2 = new session_1.AgentSession({
        actor: actor2,
        executor: new injector_1.VirtualExecutor(),
        frames: frames2,
        ui: ui2,
        confirm: true,
        localCommands: false,
        settleMs: 0,
        maxSteps: 4,
        coordinateReview: async () => [],
    });
    const res2 = await session2.run("delete the draft");
    strict_1.default.equal(res2.decision, "done");
    strict_1.default.equal(ui2.confirms.length, 1);
    strict_1.default.match(ui2.confirms[0], /consequential context/i);
});
(0, node_test_1.test)("session: confirmation denial feeds back and stops after 3 denials", async () => {
    const frames = new CountingFrames();
    const actor = new ScriptedActor([
        { type: "type", text: "Hello" },
        { type: "key", keys: ["enter"] },
        { type: "key", keys: ["enter"] },
        { type: "key", keys: ["enter"] },
    ]);
    const executor = new injector_1.VirtualExecutor();
    const ui = baseUi(false);
    const session = new session_1.AgentSession({ actor, executor, frames, ui, confirm: true, localCommands: false, settleMs: 0, maxSteps: 10 });
    const result = await session.run("send the email");
    strict_1.default.equal(result.ok, false);
    strict_1.default.equal(result.reason, "denied by user");
    strict_1.default.equal(ui.confirms.length, 3);
    strict_1.default.equal(executor.actions.length, 1); // only the type action ran
    strict_1.default.ok(result.history.some((h) => h.error === "denied by user"));
});
(0, node_test_1.test)("session: three identical clicks in a row stop as stuck", async () => {
    const frames = new CountingFrames();
    const actor = new ScriptedActor([
        { type: "click", x: 10, y: 20 },
        { type: "click", x: 10, y: 20 },
        { type: "click", x: 10, y: 20 },
        { type: "done" },
    ]);
    const executor = new injector_1.VirtualExecutor();
    const ui = baseUi();
    const session = new session_1.AgentSession({ actor, executor, frames, ui, confirm: false, localCommands: false, settleMs: 0 });
    const result = await session.run("click the button");
    strict_1.default.equal(result.ok, false);
    strict_1.default.equal(result.decision, "error");
    strict_1.default.match(result.reason, /repeated/);
    strict_1.default.equal(executor.actions.length, 2);
    strict_1.default.match(ui.dones.at(-1) || "", /same click was repeated/);
});
(0, node_test_1.test)("session: approval allows the gated action", async () => {
    const frames = new CountingFrames();
    const actor = new ScriptedActor([
        { type: "type", text: "Hello" },
        { type: "key", keys: ["enter"] },
        { type: "done", summary: "Sent" },
    ]);
    const executor = new injector_1.VirtualExecutor();
    const ui = baseUi(true);
    const session = new session_1.AgentSession({ actor, executor, frames, ui, confirm: true, localCommands: false, settleMs: 0 });
    const result = await session.run("send the email");
    strict_1.default.equal(result.ok, true);
    strict_1.default.equal(ui.confirms.length, 1);
    strict_1.default.equal(executor.actions.length, 2);
});
(0, node_test_1.test)("session: external abort stops before/inside execution", async () => {
    const frames = new CountingFrames();
    const actor = new ScriptedActor([
        { type: "move", x: 1, y: 2 },
        { type: "move", x: 3, y: 4 },
        { type: "done" },
    ]);
    const executor = new injector_1.VirtualExecutor({ latencyMs: 30 });
    const abort = new AbortController();
    const ui = baseUi();
    ui.status = (s) => {
        if (s === "working" && abort.signal && !abort.signal.aborted)
            setTimeout(() => abort.abort(), 10);
    };
    const session = new session_1.AgentSession({ actor, executor, frames, ui, confirm: false, localCommands: false, settleMs: 0 });
    const result = await session.run("move somewhere", abort.signal);
    strict_1.default.equal(result.decision, "stopped");
    strict_1.default.ok(executor.actions.length <= 1);
});
(0, node_test_1.test)("session: model error returns error result", async () => {
    const frames = new CountingFrames();
    const failing = {
        name: "failing",
        async decide() {
            throw new Error("boom");
        },
    };
    const ui = baseUi();
    const session = new session_1.AgentSession({ actor: failing, executor: new injector_1.VirtualExecutor(), frames, ui, confirm: false, localCommands: false, settleMs: 0 });
    const result = await session.run("do something");
    strict_1.default.equal(result.ok, false);
    strict_1.default.equal(result.decision, "error");
    strict_1.default.match(result.reason, /boom/);
    strict_1.default.ok(ui.states.includes("error"));
});
(0, node_test_1.test)("session: no frame -> error", async () => {
    const frames = new CountingFrames();
    frames.set(null);
    frames.waitForNext = async () => null;
    const session = new session_1.AgentSession({
        actor: new ScriptedActor([{ type: "done" }]),
        executor: new injector_1.VirtualExecutor(),
        frames,
        confirm: false,
        localCommands: false,
        frameTimeoutMs: 5,
    });
    const result = await session.run("do something");
    strict_1.default.equal(result.decision, "error");
    strict_1.default.match(result.reason, /no frame/);
});
(0, node_test_1.test)("frameDiff: ignores cursor-sized noise and detects real screen changes", () => {
    const w = 160;
    const h = 90;
    const base = new Uint8Array(w * h).fill(40);
    const same = new Uint8Array(base);
    const idle = (0, frameDiff_1.diffGray)(base, same, w, h);
    strict_1.default.equal(idle.changed, false);
    strict_1.default.equal(idle.box, null);
    // A moved cursor overlay touches a handful of pixels only.
    const cursor = new Uint8Array(base);
    for (let i = 0; i < 12; i += 1)
        cursor[10 * w + 20 + i] = 240;
    strict_1.default.equal((0, frameDiff_1.diffGray)(base, cursor, w, h).changed, false);
    // A new dialog or tab strip changes a real region.
    const dialog = new Uint8Array(base);
    for (let y = 20; y < 50; y += 1)
        for (let x = 40; x < 100; x += 1)
            dialog[y * w + x] = 220;
    const d = (0, frameDiff_1.diffGray)(base, dialog, w, h);
    strict_1.default.equal(d.changed, true);
    strict_1.default.deepEqual(d.box, { x: 40, y: 20, w: 60, h: 30 });
});
(0, node_test_1.test)("live commands: click box aims at the box center and lines accept strings", () => {
    const parsed = (0, liveCommands_1.parseLiveLine)("click box 100 200 300 400");
    strict_1.default.ok(parsed && parsed.kind === "action");
    strict_1.default.deepEqual(parsed.action, { type: "click", x: 200, y: 300, button: "left" });
    const right = (0, liveCommands_1.parseLiveLine)("rightclick box 400 400 100 200");
    strict_1.default.ok(right && right.kind === "action");
    strict_1.default.deepEqual(right.action, { type: "right_click", x: 250, y: 300 });
    const { commands } = (0, liveCommands_1.parseLiveLines)('["click box 10 20 50 60", "wait 300"]');
    strict_1.default.equal(commands.length, 2);
    strict_1.default.equal(commands[0].kind, "action");
});
(0, node_test_1.test)("live commands: @target syntax emits a target action for AT-SPI resolution", () => {
    const click = (0, liveCommands_1.parseLiveLine)('click @"Send"');
    strict_1.default.ok(click && click.kind === "action");
    strict_1.default.deepEqual(click.action, { type: "click", target: "Send" });
    const double = (0, liveCommands_1.parseLiveLine)("double @'Submit button'");
    strict_1.default.ok(double && double.kind === "action");
    strict_1.default.deepEqual(double.action, { type: "double_click", target: "Submit button" });
    const right = (0, liveCommands_1.parseLiveLine)("rightclick @\"File\"");
    strict_1.default.ok(right && right.kind === "action");
    strict_1.default.deepEqual(right.action, { type: "right_click", target: "File" });
    const smart = (0, liveCommands_1.parseLiveLine)("click @\u201cClose dialog\u201d");
    strict_1.default.ok(smart && smart.kind === "action");
    strict_1.default.deepEqual(smart.action, { type: "click", target: "Close dialog" });
    const bare = (0, liveCommands_1.parseLiveLine)("click @Search");
    strict_1.default.ok(bare && bare.kind === "action");
    strict_1.default.deepEqual(bare.action, { type: "click", target: "Search" });
    strict_1.default.equal((0, liveCommands_1.parseLiveLine)("click @"), null);
    strict_1.default.equal((0, liveCommands_1.parseLiveLine)("click @   "), null);
    // Coordinate parsing still works beside the target syntax.
    const coord = (0, liveCommands_1.parseLiveLine)("click 100 200 left x2");
    strict_1.default.ok(coord && coord.kind === "action");
    strict_1.default.deepEqual(coord.action, { type: "double_click", x: 100, y: 200 });
});
(0, node_test_1.test)("config: provider routes for OpenRouter, Ollama, and compatible gateways", () => {
    const managedKeys = [
        "OPENDIVE_PROVIDER",
        "OPENDIVE_BASE_URL",
        "OPENDIVE_API_KEY",
        "OPENDIVE_MODEL",
        "DEEPSEEK_API_KEY",
        "DEEPSEEK_BASE_URL",
        "NVIDIA_API_KEY",
        "NVIDIA_BASE_URL",
        "OPENDIVE_NIM_MODEL",
        "OPENROUTER_API_KEY",
        "OPENAI_API_KEY",
        "GEMINI_API_KEY",
        "GOOGLE_API_KEY",
        "OPENDIVE_LIVE_PROVIDER",
        "OPENDIVE_VOICE_ASR_PROVIDER",
        "XDG_CONFIG_HOME",
    ];
    const saved = new Map();
    for (const key of managedKeys) {
        saved.set(key, process.env[key]);
        // Empty strings block the repo's .env from filling test values.
        process.env[key] = "";
    }
    const restore = () => {
        for (const key of managedKeys) {
            const value = saved.get(key);
            if (value === undefined)
                delete process.env[key];
            else
                process.env[key] = value;
        }
    };
    try {
        process.env.OPENDIVE_PROVIDER = "openrouter";
        process.env.OPENDIVE_API_KEY = "or-test-key";
        process.env.OPENDIVE_MODEL = "test/model-vision";
        let cfg = (0, config_1.loadConfig)();
        strict_1.default.equal(cfg.provider, "openrouter");
        strict_1.default.equal(cfg.baseURL, "https://openrouter.ai/api/v1");
        strict_1.default.equal(cfg.model, "test/model-vision");
        strict_1.default.equal(cfg.apiKey, "or-test-key");
        strict_1.default.equal(cfg.actorConfigured, true);
        process.env.OPENDIVE_PROVIDER = "openrouter";
        delete process.env.OPENDIVE_API_KEY;
        process.env.OPENROUTER_API_KEY = "openrouter-fallback-key";
        process.env.OPENDIVE_BASE_URL = "https://gateway.example/v1/";
        cfg = (0, config_1.loadConfig)();
        strict_1.default.equal(cfg.baseURL, "https://gateway.example/v1");
        strict_1.default.equal(cfg.apiKey, "openrouter-fallback-key");
        strict_1.default.equal(cfg.actorConfigured, true);
        for (const key of managedKeys)
            process.env[key] = "";
        process.env.OPENDIVE_PROVIDER = "ollama";
        process.env.OPENDIVE_MODEL = "qwen3-vl:8b";
        cfg = (0, config_1.loadConfig)();
        strict_1.default.equal(cfg.provider, "ollama");
        strict_1.default.equal(cfg.baseURL, "http://127.0.0.1:11434/v1");
        strict_1.default.equal(cfg.model, "qwen3-vl:8b");
        strict_1.default.equal(cfg.actorConfigured, true);
        strict_1.default.ok(cfg.apiKey.length > 0);
        for (const key of managedKeys)
            process.env[key] = "";
        process.env.OPENDIVE_PROVIDER = "compatible";
        process.env.OPENDIVE_BASE_URL = "https://gateway.example/v1/";
        process.env.OPENDIVE_API_KEY = "gw-test-key";
        process.env.OPENDIVE_MODEL = "vision-tools";
        cfg = (0, config_1.loadConfig)();
        strict_1.default.equal(cfg.provider, "compatible");
        strict_1.default.equal(cfg.baseURL, "https://gateway.example/v1");
        strict_1.default.equal(cfg.model, "vision-tools");
        strict_1.default.equal(cfg.apiKey, "gw-test-key");
        strict_1.default.equal(cfg.actorConfigured, true);
        process.env.OPENDIVE_BASE_URL = "";
        cfg = (0, config_1.loadConfig)();
        strict_1.default.equal(cfg.provider, "compatible");
        strict_1.default.equal(cfg.actorConfigured, false);
    }
    finally {
        restore();
    }
});
(0, node_test_1.test)("roiDiff: ignores a small cursor near the target but catches a changed control", () => {
    const w = 160;
    const h = 90;
    const base = new Uint8Array(w * h).fill(60);
    const cursor = new Uint8Array(base);
    // 32x64 normalized point is (5,3) in this thumbnail; change 2x2 pixels there.
    for (let y = 2; y < 5; y += 1)
        for (let x = 4; x < 7; x += 1)
            cursor[y * w + x] = 230;
    strict_1.default.equal((0, frameDiff_1.roiDiff)(base, cursor, w, h, 32, 64).changed, false);
    const replaced = new Uint8Array(base);
    for (let y = 0; y < 8; y += 1)
        for (let x = 2; x < 10; x += 1)
            replaced[y * w + x] = 220;
    strict_1.default.equal((0, frameDiff_1.roiDiff)(base, replaced, w, h, 32, 64).changed, true);
});
(0, node_test_1.test)("scroll commands: natural live lines and local scroll parsing", () => {
    const a = (0, liveCommands_1.parseLiveLine)("scroll down a bit");
    strict_1.default.ok(a && a.kind === "action");
    strict_1.default.deepEqual(a.action, { type: "scroll", dx: 0, dy: 3 });
    const b = (0, liveCommands_1.parseLiveLine)("scroll up 8");
    strict_1.default.ok(b && b.kind === "action");
    strict_1.default.deepEqual(b.action, { type: "scroll", dx: 0, dy: -8 });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("scroll down a bit")?.action, { type: "scroll", dy: 3 });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("scroll the page")?.action, { type: "scroll", dy: 3 });
    strict_1.default.deepEqual((0, policy_1.parseLocalCommand)("scroll more")?.action, { type: "scroll", dy: 8 });
});
