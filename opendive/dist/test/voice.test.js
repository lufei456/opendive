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
const node_events_1 = require("node:events");
const http = __importStar(require("node:http"));
const voice_1 = require("../src/voice");
const recorder_1 = require("../src/voice/recorder");
const FRAME_SAMPLES = 480; // 30 ms at 16 kHz
function silenceFrame(samples = FRAME_SAMPLES) {
    return Buffer.alloc(samples * 2);
}
function toneFrame(amplitude = 3000, samples = FRAME_SAMPLES) {
    const b = Buffer.alloc(samples * 2);
    for (let i = 0; i < samples; i += 1) {
        const v = i % 2 === 0 ? amplitude : -amplitude;
        b.writeInt16LE(v, i * 2);
    }
    return b;
}
function repeated(frame, count) {
    return Buffer.concat(Array.from({ length: count }, () => frame));
}
(0, node_test_1.test)("voice: encodeWav header and rms16le", () => {
    const pcm = toneFrame(1000, 160);
    const wav = (0, voice_1.encodeWav)(pcm, 16000, 1);
    strict_1.default.equal(recorder_1.encodeWav, voice_1.encodeWav);
    strict_1.default.equal(wav.subarray(0, 4).toString("ascii"), "RIFF");
    strict_1.default.equal(wav.subarray(8, 12).toString("ascii"), "WAVE");
    strict_1.default.equal(wav.readUInt16LE(20), 1);
    strict_1.default.equal(wav.readUInt16LE(22), 1);
    strict_1.default.equal(wav.readUInt32LE(24), 16000);
    strict_1.default.equal(wav.readUInt32LE(28), 32000);
    strict_1.default.equal(wav.readUInt16LE(34), 16);
    strict_1.default.equal(wav.readUInt32LE(40), pcm.length);
    strict_1.default.equal(wav.readUInt32LE(4), 36 + pcm.length);
    strict_1.default.equal(wav.length, 44 + pcm.length);
    strict_1.default.deepEqual(wav.subarray(44), pcm);
    strict_1.default.equal((0, voice_1.rms16le)(silenceFrame()), 0);
    strict_1.default.ok(Math.abs((0, voice_1.rms16le)(pcm) - 1000) < 1e-6);
    strict_1.default.equal((0, voice_1.rms16le)(Buffer.alloc(0)), 0);
});
(0, node_test_1.test)("voice: clippingRatio reports saturated audio only", () => {
    strict_1.default.equal((0, voice_1.clippingRatio)(silenceFrame()), 0);
    strict_1.default.equal((0, voice_1.clippingRatio)(toneFrame(3000)), 0);
    const clipped = Buffer.alloc(FRAME_SAMPLES * 2);
    for (let i = 0; i < FRAME_SAMPLES; i += 1)
        clipped.writeInt16LE(i % 2 === 0 ? 32767 : -32768, i * 2);
    strict_1.default.equal((0, voice_1.clippingRatio)(clipped), 1);
    const half = Buffer.concat([clipped.subarray(0, FRAME_SAMPLES * 2), silenceFrame()]);
    strict_1.default.ok(Math.abs((0, voice_1.clippingRatio)(half) - 0.5) < 1e-9);
});
(0, node_test_1.test)("voice VAD: pre-roll, speech start, silence stop, chunk splits", () => {
    const v = new voice_1.VoiceActivityCollector({
        sampleRate: 16000,
        frameMs: 30,
        speechThreshold: 500,
        speechFramesNeeded: 2,
        silenceMs: 600,
        maxMs: 5000,
        startTimeoutMs: 1500,
        preRollMs: 90, // 3 frames
    });
    const audio = Buffer.concat([repeated(silenceFrame(), 10), repeated(toneFrame(3000), 15), repeated(silenceFrame(), 40)]);
    let started = 0;
    let done = false;
    let reason = "";
    // Feed in awkward chunk sizes to exercise frame reassembly.
    for (let off = 0; off < audio.length; off += 777) {
        const ev = v.push(audio.subarray(off, Math.min(audio.length, off + 777)));
        if (ev.speechStarted)
            started += 1;
        if (ev.done) {
            done = true;
            reason = ev.reason || "";
        }
    }
    strict_1.default.equal(started, 1);
    strict_1.default.equal(done, true);
    strict_1.default.equal(reason, "silence");
    strict_1.default.equal(v.speechDetected, true);
    // 3 pre-roll frames (1 silent + the 2 onset frames) + remaining 13 loud + 20 silence-limit frames.
    strict_1.default.equal(v.pcm().length, (3 + 13 + 20) * FRAME_SAMPLES * 2);
});
(0, node_test_1.test)("voice VAD: a single click does not start speech; pure silence ends with no-speech", () => {
    const v = new voice_1.VoiceActivityCollector({
        speechThreshold: 500,
        speechFramesNeeded: 2,
        startTimeoutMs: 3000,
        silenceMs: 300,
        preRollMs: 60,
    });
    const ev1 = v.push(toneFrame(3000, 480));
    strict_1.default.equal(ev1.speechStarted, false);
    const ev2 = v.push(Buffer.concat([repeated(silenceFrame(), 30), repeated(toneFrame(3000, 480), 10), repeated(silenceFrame(), 30)]));
    // The first loud frame above was isolated (a click) and did not start speech;
    // the later sustained tone does.
    strict_1.default.equal(v.speechDetected, true);
    strict_1.default.equal(v.done, true);
    strict_1.default.equal(ev2.done, true);
    strict_1.default.equal(ev2.reason, "silence");
    const silent = new voice_1.VoiceActivityCollector({ startTimeoutMs: 300, speechThreshold: 500 });
    const ev = silent.push(repeated(silenceFrame(), 20));
    strict_1.default.equal(ev.done, true);
    strict_1.default.equal(ev.reason, "no-speech");
    strict_1.default.equal(silent.speechDetected, false);
    strict_1.default.equal(silent.pcm().length, 0);
});
(0, node_test_1.test)("voice VAD: max duration cuts a continuous utterance", () => {
    const v = new voice_1.VoiceActivityCollector({
        speechThreshold: 500,
        speechFramesNeeded: 2,
        silenceMs: 1000,
        maxMs: 300, // 10 frames
        preRollMs: 0,
        startTimeoutMs: 3000,
    });
    const ev = v.push(repeated(toneFrame(2500), 30));
    strict_1.default.equal(ev.done, true);
    strict_1.default.equal(ev.reason, "max-duration");
    strict_1.default.ok(v.pcm().length <= 10 * FRAME_SAMPLES * 2);
    strict_1.default.ok(v.pcm().length >= 7 * FRAME_SAMPLES * 2);
});
(0, node_test_1.test)("voice: cleanTranscript normalizes ASR output", () => {
    strict_1.default.equal((0, voice_1.cleanTranscript)("  Open Chrome and search for OpenDive.  "), "Open Chrome and search for OpenDive.");
    strict_1.default.equal((0, voice_1.cleanTranscript)('"open chrome"'), "open chrome");
    strict_1.default.equal((0, voice_1.cleanTranscript)("Opendive, type hello"), "type hello");
    strict_1.default.equal((0, voice_1.cleanTranscript)("Hey Opendive, open chrome"), "open chrome");
    strict_1.default.equal((0, voice_1.cleanTranscript)("Transcript: open files"), "open files");
    strict_1.default.equal((0, voice_1.cleanTranscript)("```\nopen chrome\n```"), "open chrome");
    strict_1.default.equal((0, voice_1.cleanTranscript)("EMPTY"), "");
    strict_1.default.equal((0, voice_1.cleanTranscript)("empty."), "");
    strict_1.default.equal((0, voice_1.cleanTranscript)("[silence]"), "");
    strict_1.default.equal((0, voice_1.cleanTranscript)("   "), "");
});
async function withServer(handler) {
    const captured = [];
    const server = http.createServer((req, res) => {
        let raw = "";
        req.on("data", (c) => (raw += c));
        req.on("end", () => {
            const body = raw ? JSON.parse(raw) : null;
            captured.push({ url: req.url || "", auth: String(req.headers.authorization || ""), body });
            handler(req, res, body);
        });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    return {
        baseURL: `http://127.0.0.1:${port}/v1`,
        captured,
        close: async () => {
            server.closeAllConnections?.();
            await new Promise((resolve) => server.close(() => resolve()));
        },
    };
}
(0, node_test_1.test)("voice ASR: NimTranscriber sends WAV data URL and cleans transcript", async () => {
    const srv = await withServer((_req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: " Opendive, open chrome. " } }] }));
    });
    try {
        const wav = (0, voice_1.encodeWav)(toneFrame(1000, 160), 16000, 1);
        const asr = new voice_1.NimTranscriber({ apiKey: "nim-test-key", baseURL: srv.baseURL, model: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning" });
        const out = await asr.transcribe(wav);
        strict_1.default.equal(out.text, "open chrome.");
        strict_1.default.ok(out.latencyMs >= 0);
        strict_1.default.equal(out.model, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning");
        strict_1.default.equal(srv.captured.length, 1);
        const req = srv.captured[0];
        strict_1.default.match(req.url, /\/v1\/chat\/completions$/);
        strict_1.default.equal(req.auth, "Bearer nim-test-key");
        strict_1.default.equal(req.body.model, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning");
        strict_1.default.equal(req.body.stream, false);
        strict_1.default.equal(req.body.chat_template_kwargs.enable_thinking, false);
        const content = req.body.messages[0].content;
        strict_1.default.equal(content[0].type, "audio_url");
        const prefix = "data:audio/wav;base64,";
        strict_1.default.ok(content[0].audio_url.url.startsWith(prefix));
        const decoded = Buffer.from(content[0].audio_url.url.slice(prefix.length), "base64");
        strict_1.default.deepEqual(decoded, wav);
        strict_1.default.equal(content[1].type, "text");
        strict_1.default.equal(content[1].text, voice_1.TRANSCRIBE_PROMPT);
    }
    finally {
        await srv.close();
    }
});
(0, node_test_1.test)("voice ASR: EMPTY maps to empty, HTTP error is typed, key is not leaked, missing key throws", async () => {
    strict_1.default.throws(() => new voice_1.NimTranscriber({ apiKey: "" }), (err) => err instanceof voice_1.VoiceError && err.code === "missing_key");
    const srv = await withServer((req, res, body) => {
        if (body?.messages?.[0]?.content?.[1]?.text === "EMPTY_CASE") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ choices: [{ message: { content: "EMPTY" } }] }));
        }
        else {
            res.writeHead(401, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: { message: "Unauthorized access" } }));
        }
    });
    try {
        const asr = new voice_1.NimTranscriber({ apiKey: "secret-test-key", baseURL: srv.baseURL });
        const empty = await asr.transcribe((0, voice_1.encodeWav)(toneFrame(100, 80)), { prompt: "EMPTY_CASE" });
        strict_1.default.equal(empty.text, "");
        await strict_1.default.rejects(() => asr.transcribe((0, voice_1.encodeWav)(toneFrame(100, 80))), (err) => {
            strict_1.default.ok(err instanceof voice_1.VoiceError);
            strict_1.default.equal(err.code, "http_error");
            strict_1.default.match(err.message, /401/);
            strict_1.default.ok(!err.message.includes("secret-test-key"));
            return true;
        });
    }
    finally {
        await srv.close();
    }
});
(0, node_test_1.test)("voice ASR: DeepSeekTranscriber uploads multipart WAV and cleans transcript", async () => {
    const captured = [];
    const server = http.createServer((req, res) => {
        const chunks = [];
        req.on("data", (c) => chunks.push(Buffer.from(c)));
        req.on("end", () => {
            captured.push({
                url: req.url || "",
                auth: String(req.headers.authorization || ""),
                contentType: String(req.headers["content-type"] || ""),
                raw: Buffer.concat(chunks),
            });
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ text: " Open WhatsApp. " }));
        });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    try {
        const wav = (0, voice_1.encodeWav)(toneFrame(1000, 160), 16000, 1);
        const asr = new voice_1.DeepSeekTranscriber({ apiKey: "ds-test-key", baseURL: `http://127.0.0.1:${port}/v1` });
        const out = await asr.transcribe(wav);
        strict_1.default.equal(out.text, "Open WhatsApp.");
        strict_1.default.equal(out.model, "deepseek-asr");
        strict_1.default.equal(captured.length, 1);
        const req = captured[0];
        strict_1.default.equal(req.url, "/v1/tools/asr");
        strict_1.default.equal(req.auth, "Bearer ds-test-key");
        strict_1.default.match(req.contentType, /^multipart\/form-data/);
        strict_1.default.ok(req.raw.includes(Buffer.from("RIFF")));
        strict_1.default.ok(req.raw.includes(Buffer.from("voice.wav")));
    }
    finally {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(() => resolve()));
    }
});
(0, node_test_1.test)("voice ASR: createTranscriber prefers DeepSeek when a key exists and honors explicit choices", () => {
    const ds = (0, voice_1.createTranscriber)({ provider: "auto", deepseekApiKey: "d", nvidiaApiKey: "n" });
    strict_1.default.equal(ds.model, "deepseek-asr");
    const nim = (0, voice_1.createTranscriber)({ provider: "auto", nvidiaApiKey: "n" });
    strict_1.default.ok(nim instanceof voice_1.NimTranscriber);
    const forcedNim = (0, voice_1.createTranscriber)({ provider: "nim", deepseekApiKey: "d", nvidiaApiKey: "n" });
    strict_1.default.ok(forcedNim instanceof voice_1.NimTranscriber);
    strict_1.default.throws(() => (0, voice_1.createTranscriber)({ provider: "deepseek", nvidiaApiKey: "n" }), (err) => err instanceof voice_1.VoiceError && err.code === "missing_key");
    strict_1.default.throws(() => (0, voice_1.createTranscriber)({ provider: "auto" }), (err) => err instanceof voice_1.VoiceError && err.code === "missing_key");
});
(0, node_test_1.test)("voice ASR: abort rejects with AbortError without a request", async () => {
    const asr = new voice_1.NimTranscriber({ apiKey: "k", baseURL: "http://127.0.0.1:9/v1", timeoutMs: 50 });
    const abort = new AbortController();
    abort.abort();
    await strict_1.default.rejects(() => asr.transcribe(Buffer.from("RIFF"), { signal: abort.signal }), (err) => err instanceof Error && err.name === "AbortError");
});
(0, node_test_1.test)("voice recorder: missing ffmpeg binary fails cleanly", async () => {
    const rec = new voice_1.VoiceRecorder({ ffmpegBinary: "/nonexistent/opendive-ffmpeg" });
    await strict_1.default.rejects(() => rec.record(), (err) => err instanceof voice_1.VoiceError && (err.code === "spawn" || err.code === "capture"));
});
(0, node_test_1.test)("voice: LiveAudioGate drops steady background and forwards speech only", () => {
    const frame = (amp) => toneFrame(amp, 320); // 20 ms at 16 kHz
    // Steady loud playback from the start (for example a video on speakers).
    const background = new voice_1.LiveAudioGate();
    const outBg = background.push(repeated(frame(3000), 40));
    strict_1.default.equal(outBg.length, 0);
    strict_1.default.equal(background.speaking, false);
    // Quiet room, then a louder spoken burst, then silence.
    const gate = new voice_1.LiveAudioGate();
    gate.push(repeated(silenceFrame(320), 15)); // 300 ms pre-roll window
    const speech = gate.push(repeated(frame(8000), 10)); // 200 ms of speech
    strict_1.default.ok(speech.length >= 10 * 640);
    strict_1.default.equal(gate.speaking, true);
    const tail = gate.push(repeated(silenceFrame(320), 30)); // 600 ms silence
    // Trailing silence is forwarded just long enough for the server VAD, then dropped.
    strict_1.default.ok(tail.length > 0 && tail.length <= 26 * 640);
    strict_1.default.equal(gate.speaking, false);
    strict_1.default.equal(gate.push(repeated(silenceFrame(320), 10)).length, 0);
});
function fakeListenerChild() {
    const child = new node_events_1.EventEmitter();
    child.stdout = new node_events_1.EventEmitter();
    child.stderr = new node_events_1.EventEmitter();
    child.exitCode = null;
    child.killed = false;
    child.kill = () => {
        child.killed = true;
        child.exitCode = 0;
        return true;
    };
    return { child, spawnFn: ((..._args) => child) };
}
const flushMicrotasks = async () => {
    await new Promise((resolve) => setImmediate(resolve));
};
(0, node_test_1.test)("voice early: starts during silence hangover and reuses the transcript", async () => {
    const { child, spawnFn } = fakeListenerChild();
    const earlyCalls = [];
    const utterances = [];
    const listener = new voice_1.ContinuousVoiceListener({
        spawnProcess: spawnFn,
        sampleRate: 16000,
        frameMs: 30,
        speechThreshold: 500,
        speechFramesNeeded: 2,
        silenceMs: 600,
        maxMs: 5000,
        startTimeoutMs: 3000,
        preRollMs: 60,
        earlyTranscribe: async (wav, opts) => {
            earlyCalls.push({ wav, signal: opts?.signal });
            return { text: "open mail", latencyMs: 5, model: "whisper-tiny" };
        },
        onUtterance: (wav, early) => {
            utterances.push({ wav, early });
        },
    });
    try {
        listener.start();
        const feed = (chunk) => child.stdout.emit("data", chunk);
        for (let i = 0; i < 4; i += 1) {
            feed(toneFrame(3000));
            await flushMicrotasks();
        }
        strict_1.default.equal(earlyCalls.length, 0);
        // Six quiet frames (180 ms) cross the early threshold for a 600 ms stop.
        for (let i = 0; i < 6; i += 1) {
            feed(silenceFrame());
            await flushMicrotasks();
        }
        strict_1.default.equal(earlyCalls.length, 1);
        strict_1.default.ok(earlyCalls[0].wav.length <= 44 + 3 * 16000 * 2);
        strict_1.default.equal(earlyCalls[0].signal?.aborted, false);
        for (let i = 6; i < 20; i += 1)
            feed(silenceFrame());
        strict_1.default.equal(utterances.length, 1);
        strict_1.default.ok(utterances[0].early);
        const early = await utterances[0].early;
        strict_1.default.equal(early?.text, "open mail");
        strict_1.default.equal(early?.model, "whisper-tiny");
    }
    finally {
        listener.stop();
    }
});
(0, node_test_1.test)("voice early: discards resumed attempts, caps at two, and resets per utterance", async () => {
    const { child, spawnFn } = fakeListenerChild();
    const signals = [];
    const utterances = [];
    const listener = new voice_1.ContinuousVoiceListener({
        spawnProcess: spawnFn,
        sampleRate: 16000,
        frameMs: 30,
        speechThreshold: 500,
        speechFramesNeeded: 2,
        silenceMs: 600,
        maxMs: 8000,
        startTimeoutMs: 4000,
        preRollMs: 60,
        earlyTranscribe: (_wav, opts) => {
            const signal = opts?.signal;
            if (signal)
                signals.push(signal);
            return new Promise((_resolve, reject) => {
                if (signal?.aborted) {
                    reject(new Error("aborted"));
                    return;
                }
                signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
            });
        },
        onUtterance: (_wav, early) => {
            utterances.push({ early });
        },
    });
    try {
        listener.start();
        const feed = (chunk) => child.stdout.emit("data", chunk);
        const speech = async (frames) => {
            for (let i = 0; i < frames; i += 1) {
                feed(toneFrame(3000));
                await flushMicrotasks();
            }
        };
        const quiet = async (frames) => {
            for (let i = 0; i < frames; i += 1) {
                feed(silenceFrame());
                await flushMicrotasks();
            }
        };
        await speech(4);
        await quiet(6);
        strict_1.default.equal(signals.length, 1);
        strict_1.default.equal(signals[0].aborted, false);
        await speech(3);
        strict_1.default.equal(signals[0].aborted, true);
        await quiet(6);
        strict_1.default.equal(signals.length, 2);
        await speech(3);
        strict_1.default.equal(signals[1].aborted, true);
        await quiet(6);
        strict_1.default.equal(signals.length, 2);
        await quiet(20);
        strict_1.default.equal(utterances.length, 1);
        strict_1.default.equal(utterances[0].early, undefined);
        // The next utterance starts with a fresh attempt budget.
        await speech(4);
        await quiet(6);
        strict_1.default.equal(signals.length, 3);
    }
    finally {
        listener.stop();
    }
});
(0, node_test_1.test)("voice early: skips early transcription for clips longer than 3 seconds", async () => {
    const { child, spawnFn } = fakeListenerChild();
    let earlyCalls = 0;
    const utterances = [];
    const listener = new voice_1.ContinuousVoiceListener({
        spawnProcess: spawnFn,
        sampleRate: 16000,
        frameMs: 30,
        speechThreshold: 500,
        speechFramesNeeded: 2,
        silenceMs: 600,
        maxMs: 10000,
        startTimeoutMs: 3000,
        preRollMs: 60,
        earlyTranscribe: async () => {
            earlyCalls += 1;
            return { text: "should not run" };
        },
        onUtterance: (_wav, early) => {
            utterances.push({ early });
        },
    });
    try {
        listener.start();
        const feed = (chunk) => child.stdout.emit("data", chunk);
        feed(toneFrame(3000));
        feed(toneFrame(3000));
        feed(repeated(toneFrame(3000), 105));
        for (let i = 0; i < 6; i += 1) {
            feed(silenceFrame());
            await flushMicrotasks();
        }
        strict_1.default.equal(earlyCalls, 0);
        for (let i = 6; i < 20; i += 1)
            feed(silenceFrame());
        strict_1.default.equal(utterances.length, 1);
        strict_1.default.equal(utterances[0].early, undefined);
        strict_1.default.equal(earlyCalls, 0);
    }
    finally {
        listener.stop();
    }
});
(0, node_test_1.test)("voice: LiveAudioGate forwards quiet speech and rejects sub-floor noise", () => {
    const frame = (amp) => toneFrame(amp, 320); // 20 ms at 16 kHz
    const gate = new voice_1.LiveAudioGate();
    gate.push(repeated(silenceFrame(320), 15));
    // RMS 300 is about -41 dBFS: quiet speech must still open the gate.
    const quiet = gate.push(repeated(frame(300), 8));
    strict_1.default.ok(quiet.length >= 8 * 640);
    strict_1.default.equal(gate.speaking, true);
    // A steady tone at 1200 already playing sets the adaptive floor (~2400);
    // a 300-amplitude voice under it must stay gated and not stream.
    const noisy = new voice_1.LiveAudioGate();
    strict_1.default.equal(noisy.push(repeated(frame(1200), 40)).length, 0);
    const out = noisy.push(repeated(frame(300), 10));
    strict_1.default.equal(out.length, 0);
    strict_1.default.equal(noisy.speaking, false);
});
