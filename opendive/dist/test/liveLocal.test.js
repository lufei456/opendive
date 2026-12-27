"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const localLane_1 = require("../src/core/localLane");
const liveCommands_1 = require("../src/core/liveCommands");
(0, node_test_1.test)("live local lane: vertical scroll and safe chords parse", () => {
    const down = (0, localLane_1.parseLiveLocalCommand)("scroll down");
    strict_1.default.ok(down);
    strict_1.default.equal(down.kind, "scroll");
    strict_1.default.deepEqual(down.action, { type: "scroll", dx: 0, dy: 3 });
    strict_1.default.equal(down.signature, "scroll:0:3");
    const up = (0, localLane_1.parseLiveLocalCommand)("Opendive, scroll up 5 please.");
    strict_1.default.ok(up);
    strict_1.default.equal(up.kind, "scroll");
    strict_1.default.deepEqual(up.action, { type: "scroll", dx: 0, dy: -5 });
    for (const [phrase, chord] of [
        ["next tab", "ctrl+tab"],
        ["previous tab", "ctrl+shift+tab"],
        ["zoom in", "ctrl+plus"],
        ["zoom out", "ctrl+minus"],
        ["reset zoom", "ctrl+0"],
    ]) {
        const command = (0, localLane_1.parseLiveLocalCommand)(phrase);
        strict_1.default.ok(command, phrase);
        strict_1.default.equal(command.kind, "key");
        strict_1.default.deepEqual(command.action, { type: "key", keys: chord.split("+") });
    }
});
(0, node_test_1.test)("live local lane: stop phrases are local, other commands stay with the model", () => {
    const stop = (0, localLane_1.parseLiveLocalCommand)("Stop!");
    strict_1.default.ok(stop);
    strict_1.default.equal(stop.kind, "stop");
    strict_1.default.equal(stop.signature, "stop");
    const politeStop = (0, localLane_1.parseLiveLocalCommand)("please stop it");
    strict_1.default.ok(politeStop);
    strict_1.default.equal(politeStop.kind, "stop");
    strict_1.default.equal((0, localLane_1.parseLiveLocalCommand)("stop the music"), null);
    strict_1.default.equal((0, localLane_1.parseLiveLocalCommand)("open chrome"), null);
    strict_1.default.equal((0, localLane_1.parseLiveLocalCommand)("open https://example.com"), null);
    strict_1.default.equal((0, localLane_1.parseLiveLocalCommand)("type hello world"), null);
    strict_1.default.equal((0, localLane_1.parseLiveLocalCommand)("label ship it"), null);
    strict_1.default.equal((0, localLane_1.parseLiveLocalCommand)("scroll left"), null);
    strict_1.default.equal((0, localLane_1.parseLiveLocalCommand)("scroll right"), null);
    // Arbitrary key chords and generic press phrases are model-owned in live mode.
    strict_1.default.equal((0, localLane_1.parseLiveLocalCommand)("press ctrl+t"), null);
    strict_1.default.equal((0, localLane_1.parseLiveLocalCommand)("press ctrl+tab"), null);
    strict_1.default.equal((0, localLane_1.parseLiveLocalCommand)(""), null);
});
(0, node_test_1.test)("live local lane: signatures normalize keys and scroll ticks", () => {
    strict_1.default.equal((0, localLane_1.localActionSignature)({ type: "key", keys: ["Ctrl", " TAB "] }), "key:ctrl+tab");
    strict_1.default.equal((0, localLane_1.localActionSignature)({ type: "scroll", dx: 0.4, dy: -2.6 }), "scroll:0:-3");
    strict_1.default.equal((0, localLane_1.localActionSignature)({ type: "click", target: "Open" }), "click:Open:::");
    // A live model batch using the same chord maps to the same signature.
    const parsed = (0, liveCommands_1.parseLiveLine)("press ctrl+tab");
    strict_1.default.ok(parsed && parsed.kind === "action");
    strict_1.default.equal((0, localLane_1.localActionSignature)(parsed.action), "key:ctrl+tab");
});
(0, node_test_1.test)("live local lane: duplicate suppression only covers fresh identical actions", () => {
    const now = 10_000;
    let records = [];
    records = (0, localLane_1.recordLocalExecution)(records, "scroll:0:3", "Scrolled down 3 ticks.", now - 1000);
    records = (0, localLane_1.recordLocalExecution)(records, "key:ctrl+tab", "Switched to the next tab.", now - 100);
    const hit = (0, localLane_1.findDuplicateLocalExecution)(["scroll:0:3"], records, now);
    strict_1.default.ok(hit);
    strict_1.default.equal(hit.summary, "Scrolled down 3 ticks.");
    strict_1.default.equal(localLane_1.LOCAL_SUPPRESS_WINDOW_MS, 2500);
    // Expired local executions no longer suppress.
    strict_1.default.equal((0, localLane_1.findDuplicateLocalExecution)(["scroll:0:3"], records, now + 4000), null);
    // A mixed batch with any unhandled action still runs.
    strict_1.default.equal((0, localLane_1.findDuplicateLocalExecution)(["key:ctrl+tab", "click:Save:::"], records, now), null);
    strict_1.default.equal((0, localLane_1.findDuplicateLocalExecution)([], records, now), null);
    strict_1.default.equal((0, localLane_1.findDuplicateLocalExecution)(["key:ctrl+tab"], [], now), null);
    // Old records are dropped when new ones are appended.
    const trimmed = (0, localLane_1.recordLocalExecution)(records, "key:ctrl+0", "Reset zoom.", now, 500);
    strict_1.default.deepEqual(trimmed.map((r) => r.signature), ["key:ctrl+tab", "key:ctrl+0"]);
    strict_1.default.match((0, localLane_1.localCommandNote)((0, localLane_1.parseLiveLocalCommand)("scroll down")), /Already handled locally/);
    strict_1.default.match((0, localLane_1.localCommandNote)((0, localLane_1.parseLiveLocalCommand)("scroll down")), /Do not repeat/);
});
(0, node_test_1.test)("live local lane: early Whisper text is reused before falling back", async () => {
    const early = await (0, localLane_1.resolveLiveLocalTranscript)(Promise.resolve({ text: " scroll down " }));
    strict_1.default.deepEqual(early, { text: "scroll down", source: "early" });
    let fallbackCalls = 0;
    const fallback = await (0, localLane_1.resolveLiveLocalTranscript)(Promise.resolve({ text: "" }), async () => {
        fallbackCalls += 1;
        return { text: "next tab" };
    });
    strict_1.default.deepEqual(fallback, { text: "next tab", source: "fallback" });
    strict_1.default.equal(fallbackCalls, 1);
    const failedEarly = await (0, localLane_1.resolveLiveLocalTranscript)(Promise.reject(new Error("asr down")), async () => ({
        text: "zoom in",
    }));
    strict_1.default.deepEqual(failedEarly, { text: "zoom in", source: "fallback" });
    const controller = new AbortController();
    controller.abort();
    const aborted = await (0, localLane_1.resolveLiveLocalTranscript)(undefined, async () => ({ text: "late" }), controller.signal);
    strict_1.default.deepEqual(aborted, { text: "", source: "none" });
    const empty = await (0, localLane_1.resolveLiveLocalTranscript)(undefined, null);
    strict_1.default.deepEqual(empty, { text: "", source: "none" });
});
