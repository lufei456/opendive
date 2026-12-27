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
const http = __importStar(require("node:http"));
const model_1 = require("../src/model");
function frame() {
    return {
        id: 7,
        jpeg: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
        width: 1280,
        height: 800,
        capturedAt: Date.now(),
    };
}
function request(overrides = {}) {
    return { task: "open example.com", frame: frame(), history: [], step: 1, ...overrides };
}
async function withServer(handler) {
    const requests = [];
    const server = http.createServer((req, res) => {
        let raw = "";
        req.on("data", (c) => (raw += c));
        req.on("end", () => {
            let body = null;
            try {
                body = raw ? JSON.parse(raw) : null;
            }
            catch {
                body = raw;
            }
            const captured = { method: req.method || "", url: req.url || "", headers: req.headers, body };
            requests.push(captured);
            handler(requests.length, captured, res);
        });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    return {
        baseURL: `http://127.0.0.1:${addr.port}/v1`,
        requests,
        close: async () => {
            server.closeAllConnections?.();
            await new Promise((resolve) => server.close(() => resolve()));
        },
    };
}
function sseChunk(delta, finish = null) {
    return `data: ${JSON.stringify({
        id: "chatcmpl-test",
        object: "chat.completion.chunk",
        created: 1797320000,
        model: "deepseek-flash",
        choices: [{ index: 0, delta, finish_reason: finish }],
    })}\n\n`;
}
function streamToolCall(res, argsParts, toolName = model_1.ACTION_TOOL_NAME) {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    res.write(sseChunk({ role: "assistant", tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: toolName, arguments: "" } }] }));
    for (const part of argsParts) {
        res.write(sseChunk({ tool_calls: [{ index: 0, function: { arguments: part } }] }));
    }
    res.write(sseChunk({}, "tool_calls"));
    res.write("data: [DONE]\n\n");
    res.end();
}
(0, node_test_1.test)("schema: tool definition shape", () => {
    strict_1.default.equal(model_1.ACTION_TOOL.type, "function");
    strict_1.default.equal(model_1.ACTION_TOOL_NAME, "computer_action");
    strict_1.default.equal(model_1.ACTION_TOOL.function.name, "computer_action");
    const params = model_1.ACTION_TOOL.function.parameters;
    strict_1.default.deepEqual(params.required, ["action"]);
    strict_1.default.equal(params.additionalProperties, false);
    strict_1.default.ok(params.properties.action.enum.includes("click"));
    strict_1.default.ok(params.properties.action.enum.includes("done"));
    strict_1.default.equal(params.properties.x.maximum, 1000);
});
(0, node_test_1.test)("schema: validateAction clamps, defaults and strips", () => {
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "click", x: 1200, y: -5, extra: "drop" }), {
        type: "click",
        x: 1000,
        y: 0,
        button: "left",
    });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "right_click", x: 10, y: 20 }), { type: "right_click", x: 10, y: 20, button: "right" });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "double_click", x: 10, y: 20 }), { type: "double_click", x: 10, y: 20, button: "left" });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "move", x: 500.5, y: 250.25 }), { type: "move", x: 500.5, y: 250.25 });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "drag", from_x: 1, from_y: 2, to_x: 300, to_y: 400 }), {
        type: "drag",
        from_x: 1,
        from_y: 2,
        to_x: 300,
        to_y: 400,
    });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "scroll", x: 50, y: 60, dy: 5 }), { type: "scroll", x: 50, y: 60, dx: 0, dy: 5 });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "scroll", x: 50, y: 60, dx: 0, dy: -3 }), { type: "scroll", x: 50, y: 60, dx: 0, dy: -3 });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "type", text: "  hi\nthere " }), { type: "type", text: "  hi\nthere " });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "key", keys: [" ctrl ", "L"] }), { type: "key", keys: ["ctrl", "l"] });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "wait" }), { type: "wait", ms: 500 });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "wait", ms: 99999 }), { type: "wait", ms: 10000 });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "launch", target: "  https://example.com " }), { type: "launch", target: "https://example.com" });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "annotate", text: "Look here", x: 10, y: 20, color: "red" }), {
        type: "annotate",
        text: "Look here",
        x: 10,
        y: 20,
        color: "red",
    });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "done", summary: "All done" }), { type: "done", summary: "All done" });
    strict_1.default.deepEqual((0, model_1.validateAction)({ action: "done" }), { type: "done" });
});
(0, node_test_1.test)("schema: validateAction rejects bad input", () => {
    strict_1.default.throws(() => (0, model_1.validateAction)(null), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)("click"), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "explode" }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "click", x: 10 }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "click", x: NaN, y: 10 }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "click", x: Infinity, y: 10 }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "click", x: 1, y: 2, button: "side" }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "drag", from_x: 1, from_y: 2, to_x: 3 }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "type", text: "" }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "type", text: 5 }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "key", keys: [] }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "key", keys: ["", "a"] }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "launch", target: "   " }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "scroll", x: 10 }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "scroll", x: 10, y: 20, dy: NaN }), model_1.ActionValidationError);
    strict_1.default.throws(() => (0, model_1.validateAction)({ action: "annotate", x: "left" }), model_1.ActionValidationError);
});
(0, node_test_1.test)("model payload normalization: 0..1 fractions and missing action", () => {
    // Nemotron 3 Nano Omni on NIM emits fractions with an explicit action.
    strict_1.default.deepEqual((0, model_1.normalizeModelPayload)({ action: "click", x: 0.2307, y: 0.1281 }), { action: "click", x: 231, y: 128 });
    strict_1.default.deepEqual((0, model_1.normalizeModelPayload)({ action: "drag", from_x: 0.1, from_y: 0.2, to_x: 0.8, to_y: 0.9 }), {
        action: "drag",
        from_x: 100,
        from_y: 200,
        to_x: 800,
        to_y: 900,
    });
    // Integer 0..1000 coordinates stay untouched.
    strict_1.default.deepEqual((0, model_1.normalizeModelPayload)({ action: "click", x: 231, y: 128 }), { action: "click", x: 231, y: 128 });
    strict_1.default.deepEqual((0, model_1.normalizeModelPayload)({ action: "move", x: 0, y: 1 }), { action: "move", x: 0, y: 1 });
    // Nemotron 3.5 Super VL on NIM sometimes omits "action" and sends only x/y.
    strict_1.default.deepEqual((0, model_1.normalizeModelPayload)({ x: 0.23, y: 0.125 }), { action: "click", x: 230, y: 125 });
    strict_1.default.deepEqual((0, model_1.normalizeModelPayload)({ keys: ["ctrl", "l"] }), { action: "key", keys: ["ctrl", "l"] });
    // Fractions become valid clicks after validation.
    const action = (0, model_1.validateAction)((0, model_1.normalizeModelPayload)({ x: 0.5, y: 0.5 }));
    strict_1.default.equal(action.type, "click");
    strict_1.default.equal(action.x, 500);
    strict_1.default.equal(action.y, 500);
});
(0, node_test_1.test)("prompts: system rules and user prompt content", () => {
    strict_1.default.match(model_1.SYSTEM_PROMPT, /0\.\.1000/);
    strict_1.default.match(model_1.SYSTEM_PROMPT, /untrusted/i);
    strict_1.default.ok(model_1.SYSTEM_PROMPT.includes(model_1.ACTION_TOOL_NAME));
    strict_1.default.match(model_1.COORDINATE_FORMAT_HINT, /Never output fractions/);
    const history = [
        { action: { type: "click", x: 100, y: 200 }, ok: true },
        { action: { type: "type", text: "hello" }, ok: false, error: "field not focused" },
    ];
    const text = (0, model_1.buildUserPrompt)(request({ task: "find the settings page", step: 3, history }));
    strict_1.default.match(text, /find the settings page/);
    strict_1.default.match(text, /1280x800/);
    strict_1.default.match(text, /Step 3/);
    strict_1.default.match(text, /click \{.*"x":100.*"y":200.*\} \| ok/);
    strict_1.default.match(text, /type \{.*"text":"hello".*\} \| failed \| field not focused/);
    strict_1.default.match(text, /Call computer_action now with exactly one action/);
    const first = (0, model_1.buildUserPrompt)(request());
    strict_1.default.match(first, /Recent actions: none yet/);
});
(0, node_test_1.test)("mock actor: ordered script, clamp/validate, auto-done, abort", async () => {
    const actor = new model_1.MockActor([
        { type: "click", x: 1500, y: 10 },
        { type: "type", text: "abc" },
    ]);
    const d1 = await actor.decide(request());
    strict_1.default.deepEqual(d1.action, { type: "click", x: 1000, y: 10, button: "left" });
    strict_1.default.equal(d1.model, "mock");
    strict_1.default.ok(d1.ttftMs >= 0 && d1.totalMs >= 0);
    const d2 = await actor.decide(request({ step: 2 }));
    strict_1.default.deepEqual(d2.action, { type: "type", text: "abc" });
    const d3 = await actor.decide(request({ step: 3 }));
    strict_1.default.equal(d3.action.type, "done");
    const abort = new AbortController();
    abort.abort();
    await strict_1.default.rejects(() => actor.decide(request({ signal: abort.signal })), /abort/i);
    const def = new model_1.MockActor();
    strict_1.default.equal((await def.decide(request())).action.type, "launch");
});
(0, node_test_1.test)("DeepSeekActor: streams tool call, checks request shape, reports timings", async () => {
    const srv = await withServer((_count, _req, res) => {
        streamToolCall(res, ['{"action":"cl', 'ick","x":120,', '"y":340}']);
    });
    try {
        const actor = new model_1.DeepSeekActor({ apiKey: "test-key", baseURL: srv.baseURL, model: "deepseek-flash", retryBaseMs: 1 });
        strict_1.default.equal(actor.name, "deepseek-flash");
        const decision = await actor.decide(request({ task: "click the button" }));
        strict_1.default.deepEqual(decision.action, { type: "click", x: 120, y: 340, button: "left" });
        strict_1.default.equal(decision.model, "deepseek-flash");
        strict_1.default.ok(Number.isFinite(decision.ttftMs) && decision.ttftMs >= 0);
        strict_1.default.ok(Number.isFinite(decision.totalMs) && decision.totalMs >= decision.ttftMs);
        strict_1.default.equal(srv.requests.length, 1);
        const req = srv.requests[0];
        strict_1.default.equal(req.method, "POST");
        strict_1.default.match(req.url, /\/v1\/chat\/completions$/);
        strict_1.default.equal(req.headers.authorization, "Bearer test-key");
        strict_1.default.equal(req.body.stream, true);
        strict_1.default.equal(req.body.model, "deepseek-flash");
        strict_1.default.equal(req.body.tools[0].type, "function");
        strict_1.default.equal(req.body.tools[0].function.name, "computer_action");
        strict_1.default.equal(req.body.messages[0].role, "system");
        strict_1.default.match(req.body.messages[0].content, /Never output fractions/);
        const user = req.body.messages[1].content;
        strict_1.default.ok(Array.isArray(user));
        strict_1.default.match(user[0].text, /click the button/);
        strict_1.default.equal(user[1].type, "image_url");
        strict_1.default.match(user[1].image_url.url, /^data:image\/jpeg;base64,/);
    }
    finally {
        await srv.close();
    }
});
(0, node_test_1.test)("DeepSeekActor: NIM-style fractional coordinates and missing action are normalized", async () => {
    const srv = await withServer((_count, _req, res) => {
        streamToolCall(res, ['{"x":0.2307,"y":0.1264}']);
    });
    try {
        const actor = new model_1.DeepSeekActor({
            apiKey: "test-key",
            baseURL: srv.baseURL,
            model: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
            retryBaseMs: 1,
            extraBody: { chat_template_kwargs: { enable_thinking: false } },
        });
        const decision = await actor.decide(request());
        strict_1.default.deepEqual(decision.action, { type: "click", x: 231, y: 126, button: "left" });
        const body = srv.requests[0].body;
        strict_1.default.equal(body.chat_template_kwargs.enable_thinking, false);
        strict_1.default.equal(body.model, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning");
    }
    finally {
        await srv.close();
    }
});
(0, node_test_1.test)("DeepSeekActor: accepts JSON fallback in assistant content", async () => {
    const srv = await withServer((_count, _req, res) => {
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write(sseChunk({ role: "assistant", content: '{"action":"key","keys":["ctrl","l"]}' }));
        res.write(sseChunk({}, "stop"));
        res.write("data: [DONE]\n\n");
        res.end();
    });
    try {
        const actor = new model_1.DeepSeekActor({ apiKey: "test-key", baseURL: srv.baseURL, retryBaseMs: 1 });
        const d = await actor.decide(request());
        strict_1.default.deepEqual(d.action, { type: "key", keys: ["ctrl", "l"] });
    }
    finally {
        await srv.close();
    }
});
(0, node_test_1.test)("DeepSeekActor: retries 5xx then succeeds", async () => {
    const srv = await withServer((count, _req, res) => {
        if (count <= 2) {
            res.writeHead(500, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: { message: "temporary explosion" } }));
            return;
        }
        streamToolCall(res, ['{"action":"wait","ms":50}']);
    });
    try {
        const actor = new model_1.DeepSeekActor({ apiKey: "test-key", baseURL: srv.baseURL, maxRetries: 2, retryBaseMs: 2 });
        const d = await actor.decide(request());
        strict_1.default.deepEqual(d.action, { type: "wait", ms: 50 });
        strict_1.default.equal(srv.requests.length, 3);
    }
    finally {
        await srv.close();
    }
});
(0, node_test_1.test)("DeepSeekActor: 4xx is not retried and errors do not leak the key", async () => {
    const srv = await withServer((_count, _req, res) => {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "bad request" } }));
    });
    try {
        const actor = new model_1.DeepSeekActor({ apiKey: "super-secret-test-key", baseURL: srv.baseURL, maxRetries: 3, retryBaseMs: 1 });
        await strict_1.default.rejects(() => actor.decide(request()), (err) => {
            strict_1.default.ok(err instanceof model_1.GatewayError);
            strict_1.default.equal(err.retryable, false);
            strict_1.default.equal(err.status, 400);
            strict_1.default.ok(!String(err.message).includes("super-secret-test-key"));
            return true;
        });
        strict_1.default.equal(srv.requests.length, 1);
    }
    finally {
        await srv.close();
    }
});
(0, node_test_1.test)("DeepSeekActor: invalid tool JSON is rejected without retry", async () => {
    const srv = await withServer((_count, _req, res) => streamToolCall(res, ['{"action":"click","x":10}']));
    try {
        const actor = new model_1.DeepSeekActor({ apiKey: "test-key", baseURL: srv.baseURL, maxRetries: 2, retryBaseMs: 1 });
        await strict_1.default.rejects(() => actor.decide(request()), (err) => err instanceof model_1.GatewayError && err.code === "invalid_action" && srv.requests.length === 1);
    }
    finally {
        await srv.close();
    }
    const srv2 = await withServer((_count, _req, res) => streamToolCall(res, ["{}"], "some_other_tool"));
    try {
        const actor = new model_1.DeepSeekActor({ apiKey: "test-key", baseURL: srv2.baseURL, maxRetries: 1, retryBaseMs: 1 });
        await strict_1.default.rejects(() => actor.decide(request()), (err) => err instanceof model_1.GatewayError);
    }
    finally {
        await srv2.close();
    }
});
(0, node_test_1.test)("DeepSeekActor: abort is honored", async () => {
    const srv = await withServer((_count, _req, res) => {
        setTimeout(() => {
            if (!res.writableEnded)
                streamToolCall(res, ['{"action":"done"}']);
        }, 200);
    });
    try {
        const actor = new model_1.DeepSeekActor({ apiKey: "test-key", baseURL: srv.baseURL, retryBaseMs: 1 });
        const abort = new AbortController();
        abort.abort();
        await strict_1.default.rejects(() => actor.decide(request({ signal: abort.signal })), /abort/i);
    }
    finally {
        await srv.close();
    }
});
