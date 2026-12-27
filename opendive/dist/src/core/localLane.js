"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LOCAL_SUPPRESS_WINDOW_MS = void 0;
exports.localActionSignature = localActionSignature;
exports.parseLiveLocalCommand = parseLiveLocalCommand;
exports.recordLocalExecution = recordLocalExecution;
exports.findDuplicateLocalExecution = findDuplicateLocalExecution;
exports.localCommandNote = localCommandNote;
exports.resolveLiveLocalTranscript = resolveLiveLocalTranscript;
/**
 * Local command lane for live voice sessions.
 *
 * Only a small, safe set of commands runs locally while the realtime model is
 * connected: vertical scroll, tab switching, page zoom, and a clear stop.
 * Open, launch, type, click and arbitrary key chords stay with the model.
 */
const policy_1 = require("./policy");
exports.LOCAL_SUPPRESS_WINDOW_MS = 2500;
const ALLOWED_LOCAL_CHORDS = new Set(["ctrl+tab", "ctrl+shift+tab", "ctrl+plus", "ctrl+minus", "ctrl+0"]);
const STOP_PHRASES = new Set([
    "stop",
    "stop it",
    "stop now",
    "stop that",
    "stop acting",
    "stop the task",
    "stop everything",
    "halt",
]);
function stripWrapper(input) {
    return String(input || "")
        .trim()
        .replace(/^(?:hey\s+|ok(?:ay)?\s+)?opendive[,!.\s]+/i, "")
        .replace(/^(?:can you |could you |would you |will you )/i, "")
        .replace(/^please[, ]+/i, "")
        .replace(/[, ]+please$/i, "")
        .trim();
}
function cleanStopPhrase(input) {
    return stripWrapper(input)
        .toLowerCase()
        .replace(/[.!?,;:]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();
}
/** Stable signature used to match local executions against model act batches. */
function localActionSignature(action) {
    if (action.type === "scroll") {
        return `scroll:${Math.round(action.dx ?? 0)}:${Math.round(action.dy ?? 0)}`;
    }
    if (action.type === "key") {
        const keys = (action.keys || []).map((k) => String(k).trim().toLowerCase()).filter(Boolean);
        return `key:${keys.join("+")}`;
    }
    return `${action.type}:${action.target ?? ""}:${action.text ?? ""}:${action.x ?? ""}:${action.y ?? ""}`;
}
/** Parse a spoken transcript into an allowed live local command, or null. */
function parseLiveLocalCommand(input) {
    const raw = String(input || "").trim();
    if (!raw)
        return null;
    const stop = cleanStopPhrase(raw);
    if (STOP_PHRASES.has(stop)) {
        return { kind: "stop", action: null, summary: "Stopped.", phrase: raw, signature: "stop" };
    }
    const parsed = (0, policy_1.parseLocalCommand)(raw);
    if (!parsed)
        return null;
    const action = parsed.action;
    if (action.type === "scroll") {
        // Only vertical scroll at the current pointer; horizontal scroll stays remote.
        if (!action.dy || action.dx)
            return null;
        const normalized = { type: "scroll", dx: 0, dy: Math.round(action.dy) };
        return {
            kind: "scroll",
            action: normalized,
            summary: parsed.summary,
            phrase: raw,
            signature: localActionSignature(normalized),
        };
    }
    if (action.type === "key") {
        const keys = (action.keys || []).map((k) => String(k).trim().toLowerCase()).filter(Boolean);
        const chord = keys.join("+");
        if (!ALLOWED_LOCAL_CHORDS.has(chord))
            return null;
        // Generic "press KEY" commands remain model-owned; only built-in tab/zoom
        // phrases run locally.
        const phrase = stripWrapper(raw).replace(/[.!?,;:]+$/g, "").trim();
        if (/^press\b/i.test(phrase))
            return null;
        const normalized = { type: "key", keys };
        return {
            kind: "key",
            action: normalized,
            summary: parsed.summary,
            phrase: raw,
            signature: localActionSignature(normalized),
        };
    }
    // launch/open, type, click, annotate and arbitrary actions are never local in live mode.
    return null;
}
function recordLocalExecution(records, signature, summary, now, keepMs = 10_000, max = 12) {
    const next = [...records, { signature, summary, at: now }].filter((r) => now - r.at <= keepMs);
    return next.slice(-Math.max(1, max));
}
/**
 * Return the recent local execution that already covers a model act batch, or
 * null. Every action in the batch must match a local execution inside the
 * suppression window so unrelated actions in a mixed batch still run.
 */
function findDuplicateLocalExecution(actionSignatures, records, now, windowMs = exports.LOCAL_SUPPRESS_WINDOW_MS) {
    if (!actionSignatures.length)
        return null;
    const fresh = records.filter((r) => now >= r.at && now - r.at <= windowMs);
    if (!fresh.length)
        return null;
    let last = null;
    for (const signature of actionSignatures) {
        const hit = fresh.find((r) => r.signature === signature);
        if (!hit)
            return null;
        last = hit;
    }
    return last;
}
function localCommandNote(command) {
    return `Already handled locally: ${command.summary} Do not repeat this action.`;
}
/**
 * Use the speculative early Whisper transcript when it produced text; only
 * fall back to a fresh local transcription if early transcription was skipped,
 * aborted or empty.
 */
async function resolveLiveLocalTranscript(early, fallback, signal) {
    if (early) {
        try {
            const result = await early;
            const text = String(result?.text ?? "").trim();
            if (text)
                return { text, source: "early" };
        }
        catch {
            /* fall back below */
        }
    }
    if (signal?.aborted)
        return { text: "", source: "none" };
    if (fallback) {
        try {
            const result = await fallback(signal);
            const text = String(result?.text ?? "").trim();
            if (text)
                return { text, source: "fallback" };
        }
        catch {
            /* ignore */
        }
    }
    return { text: "", source: "none" };
}
