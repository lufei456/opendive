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
const os = __importStar(require("node:os"));
const path = __importStar(require("node:path"));
const node_child_process_1 = require("node:child_process");
const liveCommands_1 = require("../src/core/liveCommands");
const targeting_1 = require("../src/core/targeting");
const ocr_1 = require("../src/core/ocr");
(0, node_test_1.test)("targeting: AT-SPI hit parsing and grid tokens", () => {
    const raw = JSON.stringify([
        { name: "Open", role: "push button", score: 20, x: 960, y: 540, width: 192, height: 108, window: "x11:1:2", control: "/org/a11y/atspi/accessible/7" },
        { name: "Bad", role: "link", score: 0, x: "no", y: 0, width: 10, height: 10 },
    ]);
    const hits = (0, targeting_1.parseAtspiHits)(raw);
    strict_1.default.equal(hits.length, 1);
    strict_1.default.equal(hits[0].window, "x11:1:2");
    strict_1.default.equal(hits[0].control, "/org/a11y/atspi/accessible/7");
    // Older helper output without tokens is still accepted.
    const legacy = (0, targeting_1.parseAtspiHits)(JSON.stringify([{ name: "Legacy", role: "link", score: 0, x: 0, y: 0, width: 50, height: 20 }]));
    strict_1.default.equal(legacy.length, 1);
    strict_1.default.equal(legacy[0].window, "");
    strict_1.default.deepEqual((0, targeting_1.parseAtspiHits)('{"ok":false}'), []);
    strict_1.default.deepEqual((0, targeting_1.parseAtspiHits)("not json"), []);
    const grid = (0, targeting_1.atspiHitsToGrid)(hits, { width: 1920, height: 1080, offsetX: 0, offsetY: 0 });
    strict_1.default.equal(grid.length, 1);
    strict_1.default.equal(grid[0].n, 1);
    strict_1.default.equal(grid[0].window, "x11:1:2");
    strict_1.default.equal(grid[0].control, "/org/a11y/atspi/accessible/7");
    strict_1.default.deepEqual(grid[0].box, [500, 500, 600, 600]);
    strict_1.default.equal(grid[0].click_x, 550);
    strict_1.default.equal(grid[0].click_y, 550);
    const off = (0, targeting_1.atspiRectToGrid)({ x: 960, y: 540, width: 192, height: 108 }, { width: 1920, height: 1080, offsetX: 100, offsetY: 20 });
    strict_1.default.ok(off);
    strict_1.default.equal(off.click_x, 498);
    strict_1.default.equal(off.click_y, 531);
});
(0, node_test_1.test)("targeting: parse --matches and --apps responses", () => {
    const ok = (0, targeting_1.parseAtspiMatch)(JSON.stringify({ ok: true, x: 10, y: 20, width: 80, height: 30 }));
    strict_1.default.deepEqual(ok, { ok: true, x: 10, y: 20, width: 80, height: 30 });
    const missing = (0, targeting_1.parseAtspiMatch)(JSON.stringify({ ok: false, error: "active window changed" }));
    strict_1.default.equal(missing.ok, false);
    strict_1.default.match(missing.error || "", /active window changed/);
    strict_1.default.equal((0, targeting_1.parseAtspiMatch)(JSON.stringify({ ok: true, x: 1, y: 2, width: 0, height: 3 })).ok, false);
    strict_1.default.equal((0, targeting_1.parseAtspiMatch)("garbage").ok, false);
    const apps = (0, targeting_1.parseAtspiApps)(JSON.stringify([{ name: "Google Chrome", pid: 42, windows: 2, children: 5, active: true, token: "t" }]));
    strict_1.default.equal(apps.length, 1);
    strict_1.default.equal(apps[0].pid, 42);
    strict_1.default.equal(apps[0].windows, 2);
    strict_1.default.equal(apps[0].active, true);
});
(0, node_test_1.test)("targeting: click @ token syntax from find/show_numbers", () => {
    const plain = (0, liveCommands_1.parseLiveLine)('click @"Send"');
    strict_1.default.ok(plain && plain.kind === "action");
    strict_1.default.deepEqual(plain.action, { type: "click", target: "Send" });
    const pinned = (0, liveCommands_1.parseLiveLine)('click @"Send" window=x11:42:7 control=/org/a11y/atspi/accessible/9');
    strict_1.default.ok(pinned && pinned.kind === "action");
    strict_1.default.deepEqual(pinned.action, {
        type: "click",
        target: "Send",
        window: "x11:42:7",
        control: "/org/a11y/atspi/accessible/9",
    });
    const reversed = (0, liveCommands_1.parseLiveLine)('double @"Save file" control="/org/a11y/atspi/accessible/3" window=atspi:9:/org/a11y/atspi/accessible/1');
    strict_1.default.ok(reversed && reversed.kind === "action");
    strict_1.default.equal(reversed.action.type, "double_click");
    strict_1.default.equal(reversed.action.target, "Save file");
    strict_1.default.equal(reversed.action.control, "/org/a11y/atspi/accessible/3");
    strict_1.default.equal(reversed.action.window, "atspi:9:/org/a11y/atspi/accessible/1");
});
(0, node_test_1.test)("targeting: unlabelled coordinate click review heuristic stays usable", () => {
    const before = [];
    const rawClick = { type: "click", x: 500, y: 500 };
    strict_1.default.equal((0, targeting_1.isRawCoordinateClick)(rawClick), true);
    strict_1.default.equal((0, targeting_1.isRawCoordinateClick)({ type: "click", target: "Send" }), false);
    strict_1.default.equal((0, targeting_1.isRawCoordinateClick)({ type: "click", x: 10, y: 10, window: "w", control: "c" }), false);
    // Near an accessible control in a benign task: no review.
    const near = (0, targeting_1.decideCoordinateClickReview)(rawClick, "open the page", before, [{ box: [460, 460, 540, 540] }]);
    strict_1.default.equal(near.review, false);
    // Far from any accessible control while AT-SPI exposes controls: review.
    const far = (0, targeting_1.decideCoordinateClickReview)(rawClick, "open the page", before, [{ box: [0, 0, 100, 100] }]);
    strict_1.default.equal(far.review, true);
    strict_1.default.equal(far.reason, "no-accessible-control");
    strict_1.default.match(far.question, /click at \(500, 500\)/);
    strict_1.default.match(far.question, /no accessible control/i);
    // No accessible controls at all (canvas app / no AT-SPI): benign click stays frictionless.
    strict_1.default.equal((0, targeting_1.decideCoordinateClickReview)(rawClick, "open the page", before, []).review, false);
    // Risky task context still asks even without accessible info.
    const risky = (0, targeting_1.decideCoordinateClickReview)(rawClick, "delete the draft", before, []);
    strict_1.default.equal(risky.review, true);
    strict_1.default.equal(risky.reason, "risky");
    // Labelled/token clicks are verified elsewhere, never reviewed here.
    strict_1.default.equal((0, targeting_1.decideCoordinateClickReview)({ type: "click", target: "Delete", x: 500, y: 500 }, "delete the draft", before, []).review, false);
});
(0, node_test_1.test)("targeting: stale ROI guard uses the target patch", () => {
    const w = 160;
    const h = 90;
    const base = new Uint8Array(w * h).fill(60);
    const ref = { data: base, width: w, height: h };
    const cursor = new Uint8Array(base);
    for (let y = 2; y < 5; y += 1)
        for (let x = 4; x < 7; x += 1)
            cursor[y * w + x] = 230;
    strict_1.default.equal((0, targeting_1.checkPointerTargetsStale)(ref, { data: cursor, width: w, height: h }, [{ x: 32, y: 64 }]).stale, false);
    const replaced = new Uint8Array(base);
    for (let y = 0; y < 10; y += 1)
        for (let x = 2; x < 12; x += 1)
            replaced[y * w + x] = 220;
    const stale = (0, targeting_1.checkPointerTargetsStale)(ref, { data: replaced, width: w, height: h }, [{ x: 500, y: 500 }, { x: 32, y: 64 }]);
    strict_1.default.equal(stale.stale, true);
    strict_1.default.equal(stale.nx, 32);
    strict_1.default.equal(stale.ny, 64);
    // Mismatched thumbnail sizes are not compared rather than falsely rejecting.
    strict_1.default.equal((0, targeting_1.checkPointerTargetsStale)(ref, { data: replaced, width: 80, height: 45 }, [{ x: 32, y: 64 }]).stale, false);
});
(0, node_test_1.test)("targeting: Chrome accessibility detection", () => {
    const closed = (0, targeting_1.evaluateChromeAccessibility)(false, [], 10);
    strict_1.default.equal(closed.running, false);
    strict_1.default.equal(closed.exposed, true);
    strict_1.default.equal(closed.warning, "");
    // A window node with zero accessible children is not exposed.
    const emptyWindow = (0, targeting_1.evaluateChromeAccessibility)(true, [{ name: "Google Chrome", windows: 1, children: 0 }], 10);
    strict_1.default.equal(emptyWindow.exposed, false);
    strict_1.default.match(emptyWindow.warning, /--force-renderer-accessibility/);
    const exposed = (0, targeting_1.evaluateChromeAccessibility)(true, [{ name: "Google Chrome", windows: 1, children: 4 }], 10);
    strict_1.default.equal(exposed.exposed, true);
    strict_1.default.equal(exposed.warning, "");
    const missing = (0, targeting_1.evaluateChromeAccessibility)(true, [{ name: "Firefox", windows: 2, children: 3 }], 10);
    strict_1.default.equal(missing.running, true);
    strict_1.default.equal(missing.exposed, false);
    strict_1.default.match(missing.warning, /--force-renderer-accessibility/);
    strict_1.default.match(missing.warning, /chrome:\/\/accessibility/);
    const noWindows = (0, targeting_1.evaluateChromeAccessibility)(true, [{ name: "Chromium", windows: 0, children: 0 }], 10);
    strict_1.default.equal(noWindows.exposed, false);
    // Missing/broken helper is reported distinctly instead of blaming Chrome.
    const helperMissing = (0, targeting_1.evaluateChromeAccessibility)(true, [], 10, false);
    strict_1.default.equal(helperMissing.running, true);
    strict_1.default.equal(helperMissing.exposed, false);
    strict_1.default.match(helperMissing.warning, /helper/i);
    strict_1.default.doesNotMatch(helperMissing.warning, /force-renderer-accessibility/);
    strict_1.default.equal((0, targeting_1.isChromeProcessName)("google-chrome-stable"), true);
    strict_1.default.equal((0, targeting_1.isChromeProcessName)("/opt/google/chrome/chrome"), true);
    strict_1.default.equal((0, targeting_1.isChromeProcessName)("chromium-browser"), true);
    strict_1.default.equal((0, targeting_1.isChromeProcessName)("chrome_crashpad_handler"), false);
    strict_1.default.equal((0, targeting_1.isChromeProcessName)("electron"), false);
});
(0, node_test_1.test)("targeting: Chrome process detection, relaunch args and decision", () => {
    const processes = (0, targeting_1.detectChromeProcesses)([
        {
            pid: 500,
            exe: "/opt/google/chrome/chrome",
            argv: ["/opt/google/chrome/chrome", "--user-data-dir=/home/u/.config/google-chrome", "--profile-directory=Default"],
        },
        { pid: 501, exe: "/opt/google/chrome/chrome", argv: ["/opt/google/chrome/chrome", "--type=renderer"] },
        { pid: 502, exe: "/opt/google/chrome/chrome", argv: ["/opt/google/chrome/chrome", "--type=crashpad-handler"] },
        // comm/cmdline fallback when /proc/<pid>/exe is unreadable
        { pid: 503, argv: ["/usr/bin/google-chrome-stable", "--user-data-dir=/tmp/chrome", "--profile-directory=Work", "--force-renderer-accessibility"] },
        { pid: 504, exe: "/usr/lib/chromium-browser/chromium-browser", argv: "chromium-browser --type=gpu-process" },
        { pid: 505, exe: "/usr/bin/firefox", argv: ["firefox"] },
    ]);
    strict_1.default.equal(processes.length, 2);
    strict_1.default.deepEqual(processes.map((p) => p.pid), [500, 503]);
    strict_1.default.equal(processes[0].forceRendererAccessibility, false);
    strict_1.default.deepEqual(processes[0].userDataDirArgs, ["--user-data-dir=/home/u/.config/google-chrome"]);
    strict_1.default.equal(processes[1].forceRendererAccessibility, true);
    strict_1.default.deepEqual(processes[1].profileArgs, ["--profile-directory=Work"]);
    strict_1.default.deepEqual((0, targeting_1.buildChromeRelaunchArgs)([
        "/usr/bin/google-chrome",
        "--user-data-dir=/tmp/chrome",
        "--profile-directory=Work",
        "--no-first-run",
    ]), ["--user-data-dir=/tmp/chrome", "--profile-directory=Work", "--force-renderer-accessibility", "--restore-last-session"]);
    // Existing accessibility and restore flags are not duplicated.
    strict_1.default.deepEqual((0, targeting_1.buildChromeRelaunchArgs)(["--force-renderer-accessibility", "--restore-last-session", "--user-data-dir=/tmp/c"]), ["--user-data-dir=/tmp/c", "--force-renderer-accessibility", "--restore-last-session"]);
    strict_1.default.deepEqual((0, targeting_1.buildChromeRelaunchArgs)([]), ["--force-renderer-accessibility", "--restore-last-session"]);
    strict_1.default.deepEqual((0, targeting_1.planChromeAccessibilityRelaunch)([], false), {
        needed: false,
        reason: "not-running",
        message: "Chrome is not running.",
    });
    strict_1.default.deepEqual((0, targeting_1.planChromeAccessibilityRelaunch)(processes, true), {
        needed: false,
        reason: "already-exposed",
        message: "Chrome already exposes accessibility.",
    });
    const plan = (0, targeting_1.planChromeAccessibilityRelaunch)(processes, false);
    strict_1.default.equal(plan.needed, true);
    if (plan.needed) {
        strict_1.default.equal(plan.pid, 500);
        strict_1.default.equal(plan.binary, "/opt/google/chrome/chrome");
        strict_1.default.deepEqual(plan.args, [
            "--user-data-dir=/home/u/.config/google-chrome",
            "--profile-directory=Default",
            "--force-renderer-accessibility",
            "--restore-last-session",
        ]);
    }
    // A force flag that has not produced AT-SPI controls yet uses its own warning.
    const flagPending = (0, targeting_1.evaluateChromeAccessibility)(true, [], 10, true, true);
    strict_1.default.equal(flagPending.forceRendererAccessibility, true);
    strict_1.default.match(flagPending.warning, /Enable Chrome accessibility in Settings/);
    strict_1.default.doesNotMatch(flagPending.warning, /will not restart/);
});
(0, node_test_1.test)("ocr: parse tesseract TSV, match query, convert to grid", () => {
    const tsv = [
        "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
        "5\t1\t1\t1\t1\t1\t192\t108\t144\t54\t91\tSave",
        "5\t1\t1\t1\t1\t2\t350\t108\t100\t54\t88\tchanges",
        "5\t1\t1\t1\t2\t1\t192\t200\t80\t30\t12\tnoise",
        "5\t1\t1\t1\t2\t2\t300\t200\t80\t30\t70\tCancel",
    ].join("\n");
    const words = (0, ocr_1.parseTesseractTsv)(tsv);
    strict_1.default.equal(words.length, 3);
    strict_1.default.equal(words[0].text, "Save");
    strict_1.default.equal(words[0].conf, 91);
    const matched = (0, ocr_1.matchOcrWords)(words, "save");
    strict_1.default.equal(matched.length, 1);
    strict_1.default.equal(matched[0].text, "Save");
    const grid = (0, ocr_1.ocrWordsToGrid)(matched, { width: 1920, height: 1080, offsetX: 0, offsetY: 0 });
    strict_1.default.equal(grid.length, 1);
    strict_1.default.equal(grid[0].source, "ocr");
    strict_1.default.deepEqual(grid[0].box, [100, 100, 175, 150]);
    strict_1.default.equal(grid[0].click_x, 138);
    strict_1.default.equal(grid[0].click_y, 125);
    strict_1.default.deepEqual((0, ocr_1.matchOcrWords)(words, ""), []);
    // Multi-word query groups TSV words into a combined line box.
    const phrase = (0, ocr_1.matchOcrWords)(words, "Save changes");
    strict_1.default.equal(phrase.length, 1);
    strict_1.default.equal(phrase[0].text, "Save changes");
    strict_1.default.equal(phrase[0].x, 192);
    strict_1.default.equal(phrase[0].y, 108);
    strict_1.default.equal(phrase[0].width, 258);
    strict_1.default.equal(phrase[0].height, 54);
    // Unicode-aware tokenization and diacritic/case-insensitive matching.
    const unicodeTsv = [
        "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
        "5\t1\t1\t1\t1\t1\t10\t10\t80\t20\t90\tCafé",
        "5\t1\t1\t1\t1\t2\t100\t10\t80\t20\t90\t保存",
    ].join("\n");
    const unicodeWords = (0, ocr_1.parseTesseractTsv)(unicodeTsv);
    strict_1.default.equal(unicodeWords.length, 2);
    strict_1.default.deepEqual((0, ocr_1.ocrTokens)("  Café,  保存!  "), ["cafe", "保存"]);
    const accented = (0, ocr_1.matchOcrWords)(unicodeWords, "CAFE");
    strict_1.default.equal(accented.length, 1);
    strict_1.default.equal(accented[0].text, "Café");
    const cjk = (0, ocr_1.matchOcrWords)(unicodeWords, "保存");
    strict_1.default.equal(cjk.length, 1);
    strict_1.default.equal(cjk[0].text, "保存");
});
(0, node_test_1.test)("targeting: geometry keeps zero portal offsets and scoping preference", () => {
    const geom = (0, targeting_1.resolveScreenGeometry)({ x: 1920, y: 0, width: 1920, height: 1080 }, { positionX: 0, positionY: 0, width: 1280, height: 800 });
    strict_1.default.deepEqual(geom, { width: 1280, height: 800, offsetX: 0, offsetY: 0 });
    const fallback = (0, targeting_1.resolveScreenGeometry)({ x: 1920, y: 40, width: 1920, height: 1080 }, null);
    strict_1.default.deepEqual(fallback, { width: 1920, height: 1080, offsetX: 1920, offsetY: 40 });
    // X11 active-window path only on real X11.
    strict_1.default.equal((0, targeting_1.shouldUseX11ActiveWindow)({ DISPLAY: ":0", XDG_SESSION_TYPE: "x11" }), true);
    strict_1.default.equal((0, targeting_1.shouldUseX11ActiveWindow)({ DISPLAY: ":0" }), true);
    strict_1.default.equal((0, targeting_1.shouldUseX11ActiveWindow)({ DISPLAY: ":0", WAYLAND_DISPLAY: "wayland-0", XDG_SESSION_TYPE: "x11" }), false);
    strict_1.default.equal((0, targeting_1.shouldUseX11ActiveWindow)({ DISPLAY: ":0", XDG_SESSION_TYPE: "wayland" }), false);
    strict_1.default.equal((0, targeting_1.shouldUseX11ActiveWindow)({ DISPLAY: ":0", OPENDIVE_ATSPI_NO_X11: "1" }), false);
    strict_1.default.equal((0, targeting_1.shouldUseX11ActiveWindow)({ XDG_SESSION_TYPE: "x11" }), false);
});
(0, node_test_1.test)("targeting: sibling window tokens survive grid conversion and action review", () => {
    const hits = (0, targeting_1.parseAtspiHits)(JSON.stringify([
        { name: "Open", role: "push button", score: 10, x: 10, y: 20, width: 80, height: 30, window: "atspi:111:/win/1", control: "c1" },
        { name: "Save", role: "push button", score: 10, x: 120, y: 180, width: 80, height: 30, window: "atspi:111:/win/3", control: "c3" },
    ]));
    const grid = (0, targeting_1.atspiHitsToGrid)(hits, { width: 1000, height: 1000, offsetX: 0, offsetY: 0 });
    strict_1.default.equal(grid.length, 2);
    strict_1.default.equal(grid[0].window, "atspi:111:/win/1");
    strict_1.default.equal(grid[1].window, "atspi:111:/win/3");
    strict_1.default.notEqual(grid[0].window, grid[1].window);
    const match = (0, targeting_1.parseAtspiMatch)(JSON.stringify({ ok: true, x: 1, y: 2, width: 3, height: 4, window: "atspi:111:/win/3", control: "c3", name: "Save" }));
    strict_1.default.equal(match.window, "atspi:111:/win/3");
    strict_1.default.equal(match.control, "c3");
    const raw = { type: "click", x: 900, y: 900 };
    const before = [];
    const far = (0, targeting_1.decideActionReview)(raw, "open the page", before, [{ box: [0, 0, 100, 100] }]);
    strict_1.default.equal(far.review, true);
    strict_1.default.equal(far.reason, "no-accessible-control");
    const near = (0, targeting_1.decideActionReview)(raw, "open the page", before, [{ box: [850, 850, 950, 950] }]);
    strict_1.default.equal(near.review, false);
    const risky = (0, targeting_1.decideActionReview)(raw, "delete the draft", before, []);
    strict_1.default.equal(risky.review, true);
    strict_1.default.equal(risky.reason, "risky");
    strict_1.default.equal((0, targeting_1.decideActionReview)({ type: "click", target: "Save", x: 1, y: 1 }, "delete the draft", before, []).review, false);
});
function writeMockGi(root) {
    fs.mkdirSync(path.join(root, "gi", "repository"), { recursive: true });
    fs.writeFileSync(path.join(root, "gi", "__init__.py"), "def require_version(name, version):\n    return None\n");
    fs.writeFileSync(path.join(root, "gi", "repository", "__init__.py"), "from . import Atspi\n");
    fs.writeFileSync(path.join(root, "gi", "repository", "Atspi.py"), `import os

class CoordType:
    SCREEN = 0

class StateType:
    SHOWING = 0
    VISIBLE = 1
    ENABLED = 2
    ACTIVE = 3

class StateSet:
    def __init__(self, names):
        self.names = set(names)
    def contains(self, state):
        return state in self.names

class Ext:
    def __init__(self, x, y, w, h):
        self.x = x
        self.y = y
        self.width = w
        self.height = h

class Node:
    def __init__(self, name, role, path, states=None, children=None, ext=(0, 0, 10, 10), pid=0):
        self._name = name
        self._role = role
        self._path = path
        self._states = states if states is not None else StateSet([0, 1, 2])
        self._children = children or []
        self._ext = ext
        self._pid = pid
    def get_name(self):
        return self._name
    def get_role_name(self):
        return self._role
    def get_child_count(self):
        return len(self._children)
    def get_child_at_index(self, i):
        if 0 <= i < len(self._children):
            return self._children[i]
        return None
    def get_state_set(self):
        return self._states
    def get_extents(self, coord):
        return Ext(*self._ext)
    def get_process_id(self):
        return self._pid
    @property
    def path(self):
        return self._path

def get_desktop(index):
    active = os.environ.get("FAKE_ACTIVE", "1")
    sibling = os.environ.get("FAKE_SIBLING", "") == "1"
    open_btn = Node("Open", "push button", "/fake/win1/open", StateSet([0, 1, 2]), ext=(10, 20, 80, 30), pid=111)
    secret = Node("Password field", "entry", "/fake/win1/secret", StateSet([0, 1, 2]), ext=(10, 60, 80, 30), pid=111)
    hidden = Node("Hidden", "push button", "/fake/win1/hidden", StateSet([0, 1]), ext=(10, 100, 80, 30), pid=111)
    huge = Node("Huge", "push button", "/fake/win1/huge", StateSet([0, 1, 2]), ext=(0, 0, 4000, 20), pid=111)
    frame1_states = StateSet([0, 1, 2, 3] if active == "1" else [0, 1, 2])
    frame1_children = [] if sibling else [open_btn, secret, hidden, huge]
    frame1 = Node("App One", "frame", "/org/a11y/atspi/accessible/1", frame1_states, frame1_children, (0, 0, 800, 600), 111)
    app1_children = [frame1]
    if sibling:
        save_btn = Node("Save changes", "push button", "/fake/win3/save", StateSet([0, 1, 2]), ext=(120, 180, 140, 34), pid=111)
        frame3 = Node("Dialog", "dialog", "/org/a11y/atspi/accessible/3", StateSet([0, 1, 2]), [save_btn], (100, 140, 400, 300), 111)
        app1_children = [frame1, frame3]
    app1 = Node("App One", "application", "/org/a11y/atspi/accessible/root1", StateSet([]), app1_children, (0, 0, 1, 1), 111)
    close_btn = Node("Close", "push button", "/fake/win2/close", StateSet([0, 1, 2]), ext=(300, 40, 60, 30), pid=222)
    frame2_states = StateSet([0, 1, 2, 3] if active == "2" else [0, 1, 2])
    frame2 = Node("App Two", "frame", "/org/a11y/atspi/accessible/2", frame2_states, [close_btn], (200, 20, 500, 400), 222)
    app2 = Node("App Two", "application", "/org/a11y/atspi/accessible/root2", StateSet([]), [frame2], (0, 0, 1, 1), 222)
    return Node("desktop", "desktop", "/root", StateSet([]), [app1, app2], (0, 0, 1920, 1080), 0)
`);
}
(0, node_test_1.test)("atspi helper: active-window scoping, tokens, --list, --matches, --apps with mock gi", (t) => {
    const script = path.resolve(__dirname, "../../native/linux/atspi_find.py");
    strict_1.default.ok(fs.existsSync(script), "atspi_find.py should exist");
    const probe = (0, node_child_process_1.spawnSync)("python3", ["--version"], { encoding: "utf8" });
    if (probe.error || probe.status !== 0) {
        t.skip("python3 is not available");
        return;
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "opendive-atspi-"));
    try {
        writeMockGi(tmp);
        const run = (args, env = {}) => {
            const res = (0, node_child_process_1.spawnSync)("python3", [script, ...args], {
                encoding: "utf8",
                timeout: 5000,
                env: { ...process.env, PYTHONPATH: tmp, OPENDIVE_ATSPI_NO_X11: "1", ...env },
            });
            strict_1.default.equal(res.status, 0, res.stderr);
            return JSON.parse(res.stdout);
        };
        const list = run(["--list", "10"]);
        strict_1.default.ok(Array.isArray(list));
        const names = list.map((h) => h.name);
        strict_1.default.deepEqual(names, ["Open"]);
        strict_1.default.equal(list[0].window, "atspi:111:/org/a11y/atspi/accessible/1");
        strict_1.default.equal(list[0].control, "/fake/win1/open");
        strict_1.default.equal(list[0].x, 10);
        strict_1.default.equal(list[0].y, 20);
        strict_1.default.equal(list[0].width, 80);
        strict_1.default.equal(list[0].height, 30);
        const query = run(["open"]);
        strict_1.default.equal(query.length, 1);
        strict_1.default.equal(query[0].name, "Open");
        const ok = run(["--matches", list[0].window, list[0].control, list[0].name]);
        strict_1.default.equal(ok.ok, true);
        strict_1.default.deepEqual([ok.x, ok.y, ok.width, ok.height], [10, 20, 80, 30]);
        // Token-first matching allows case/word drift in the model name.
        const fuzzyLower = run(["--matches", list[0].window, list[0].control, "open"]);
        strict_1.default.equal(fuzzyLower.ok, true);
        const fuzzyExtra = run(["--matches", list[0].window, list[0].control, "Open the button"]);
        strict_1.default.equal(fuzzyExtra.ok, true);
        const tokenOnly = run(["--matches", list[0].window, list[0].control]);
        strict_1.default.equal(tokenOnly.ok, true);
        const wrongName = run(["--matches", list[0].window, list[0].control, "Cancel"]);
        strict_1.default.equal(wrongName.ok, false);
        strict_1.default.match(String(wrongName.error), /name/i);
        // Combined fresh find + verify in one helper invocation.
        const resolved = run(["--resolve", "open"]);
        strict_1.default.equal(resolved.ok, true);
        strict_1.default.equal(resolved.control, list[0].control);
        strict_1.default.equal(resolved.window, list[0].window);
        strict_1.default.deepEqual([resolved.x, resolved.y, resolved.width, resolved.height], [10, 20, 80, 30]);
        // Sibling-window fallback tags hits with the sibling's own window token
        // and --matches resolves that exact window node.
        const siblingHits = run(["save changes"], { FAKE_SIBLING: "1" });
        strict_1.default.equal(siblingHits.length, 1);
        strict_1.default.equal(siblingHits[0].name, "Save changes");
        strict_1.default.equal(siblingHits[0].window, "atspi:111:/org/a11y/atspi/accessible/3");
        const siblingMatch = run(["--matches", siblingHits[0].window, siblingHits[0].control, "save changes"], { FAKE_SIBLING: "1" });
        strict_1.default.equal(siblingMatch.ok, true);
        strict_1.default.deepEqual([siblingMatch.x, siblingMatch.y, siblingMatch.width, siblingMatch.height], [120, 180, 140, 34]);
        const siblingResolve = run(["--resolve", "save changes", "--window", siblingHits[0].window], { FAKE_SIBLING: "1" });
        strict_1.default.equal(siblingResolve.ok, true);
        strict_1.default.equal(siblingResolve.window, siblingHits[0].window);
        // The active frame token that previously owned the fallback hits cannot
        // verify the sibling control.
        const wrongSiblingWindow = run(["--matches", "atspi:111:/org/a11y/atspi/accessible/1", siblingHits[0].control, "Save changes"], { FAKE_SIBLING: "1" });
        strict_1.default.equal(wrongSiblingWindow.ok, false);
        // Opendive's own pid is excluded from active-window scoping.
        const ignored = run(["--list", "10"], { OPENDIVE_PID: "111" });
        strict_1.default.ok(!ignored.some((h) => (h.window || "").startsWith("atspi:111:")));
        const appsIgnored = run(["--apps"], { OPENDIVE_PID: "111" });
        strict_1.default.ok(!appsIgnored.some((a) => a.pid === 111));
        const wrongControl = run(["--matches", list[0].window, "/fake/win1/nope", "Open"]);
        strict_1.default.equal(wrongControl.ok, false);
        const wrongWindow = run(["--matches", "atspi:111:/wrong", list[0].control, "Open"]);
        strict_1.default.equal(wrongWindow.ok, false);
        // Switching the active window invalidates the old window token.
        const switched = run(["--matches", list[0].window, list[0].control, "Open"], { FAKE_ACTIVE: "2" });
        strict_1.default.equal(switched.ok, false);
        const list2 = run(["--list", "10"], { FAKE_ACTIVE: "2" });
        strict_1.default.deepEqual(list2.map((h) => h.name), ["Close"]);
        strict_1.default.equal(list2[0].window, "atspi:222:/org/a11y/atspi/accessible/2");
        const apps = run(["--apps"], { FAKE_ACTIVE: "2" });
        strict_1.default.equal(apps.length, 2);
        const activeApps = apps.filter((a) => a.active);
        strict_1.default.equal(activeApps.length, 1);
        strict_1.default.equal(activeApps[0].name, "App Two");
    }
    finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});
(0, node_test_1.test)("atspi helper: --serve line-delimited JSON bridge with mock gi", async (t) => {
    const script = path.resolve(__dirname, "../../native/linux/atspi_find.py");
    const probe = (0, node_child_process_1.spawnSync)("python3", ["--version"], { encoding: "utf8" });
    if (probe.error || probe.status !== 0) {
        t.skip("python3 is not available");
        return;
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "opendive-atspi-serve-"));
    writeMockGi(tmp);
    const child = (0, node_child_process_1.spawn)("python3", [script, "--serve"], {
        stdio: ["pipe", "pipe", "pipe"],
        env: { ...process.env, PYTHONPATH: tmp, OPENDIVE_ATSPI_NO_X11: "1" },
    });
    let buffer = "";
    const queued = [];
    const waiters = [];
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
        buffer += chunk;
        let index = buffer.indexOf("\n");
        while (index >= 0) {
            const line = buffer.slice(0, index).trim();
            buffer = buffer.slice(index + 1);
            index = buffer.indexOf("\n");
            if (!line)
                continue;
            const parsed = JSON.parse(line);
            const waiter = waiters.shift();
            if (waiter)
                waiter(parsed);
            else
                queued.push(parsed);
        }
    });
    const nextLine = (timeoutMs = 5000) => {
        const ready = queued.shift();
        if (ready)
            return Promise.resolve(ready);
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error("AT-SPI serve response timed out")), timeoutMs);
            waiters.push((line) => {
                clearTimeout(timer);
                resolve(line);
            });
        });
    };
    const send = (request) => {
        child.stdin.write(`${JSON.stringify(request)}\n`);
        return nextLine();
    };
    try {
        const apps = await send({ id: 1, op: "apps" });
        strict_1.default.equal(apps.id, 1);
        strict_1.default.equal(apps.ok, true);
        strict_1.default.deepEqual(apps.apps.map((a) => a.name), ["App One", "App Two"]);
        const list = await send({ id: 2, op: "list", limit: 10 });
        strict_1.default.equal(list.ok, true);
        const hits = list.hits;
        strict_1.default.deepEqual(hits.map((h) => h.name), ["Open"]);
        strict_1.default.equal(hits[0].window, "atspi:111:/org/a11y/atspi/accessible/1");
        const find = await send({ id: 3, op: "find", target: "open" });
        strict_1.default.equal(find.ok, true);
        strict_1.default.equal(find.hits.length, 1);
        const matches = await send({
            id: 4,
            op: "matches",
            window: hits[0].window,
            control: hits[0].control,
            name: "Open",
        });
        strict_1.default.equal(matches.ok, true);
        const match = matches.match;
        strict_1.default.equal(match.ok, true);
        strict_1.default.deepEqual([match.x, match.y, match.width, match.height], [10, 20, 80, 30]);
        const wrong = await send({
            id: 5,
            op: "matches",
            window: hits[0].window,
            control: "/fake/win1/nope",
            name: "Open",
        });
        strict_1.default.equal(wrong.ok, false);
        strict_1.default.equal(typeof wrong.error, "string");
        const resolved = await send({ id: 6, op: "resolve", target: "open" });
        strict_1.default.equal(resolved.ok, true);
        strict_1.default.equal(resolved.match.control, hits[0].control);
        // Requests still scope to the active window and honor the excluded pid.
        const ignored = await send({ id: 7, op: "list", limit: 10, pid: 111 });
        strict_1.default.equal(ignored.ok, true);
        strict_1.default.ok(!ignored.hits.some((h) => (h.window || "").startsWith("atspi:111:")));
        const unknown = await send({ id: 8, op: "bogus" });
        strict_1.default.equal(unknown.ok, false);
        strict_1.default.match(String(unknown.error), /unknown op/);
        // Malformed input does not kill the serve loop.
        child.stdin.write("not json\n");
        const malformed = await nextLine();
        strict_1.default.equal(malformed.ok, false);
        strict_1.default.equal(malformed.id, null);
        const stillAlive = await send({ id: 9, op: "find", target: "close" });
        strict_1.default.equal(stillAlive.ok, true);
        strict_1.default.deepEqual(stillAlive.hits.map((h) => h.name), []);
    }
    finally {
        child.stdin.end();
        await new Promise((resolve) => {
            if (child.exitCode !== null)
                return resolve();
            child.once("exit", () => resolve());
            setTimeout(() => resolve(), 1500);
        });
        if (child.exitCode === null)
            child.kill("SIGKILL");
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});
