import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSSE } from "../src/parse.js";
import { reconstructAnthropic } from "../src/anthropic.js";
import { reconstructOpenAI } from "../src/openai.js";
import { reconstruct } from "../src/index.js";

test("anthropic: ping events are ignored without breaking reconstruction", () => {
  const raw =
    'event: message_start\ndata: {"type":"message_start","message":{"id":"m","role":"assistant"}}\n\n' +
    "event: ping\ndata: {\"type\":\"ping\"}\n\n" +
    'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n' +
    "event: ping\ndata: {\"type\":\"ping\"}\n\n" +
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ok"}}\n\n' +
    'event: message_stop\ndata: {"type":"message_stop"}\n\n';
  const r = reconstructAnthropic(parseSSE(raw));
  assert.equal(r.content, "ok");
  assert.equal(r.done, true);
});

test("openai: infers assistant role when delta omits it", () => {
  const raw = 'data: {"choices":[{"index":0,"delta":{"content":"hello"}}]}\n\ndata: [DONE]\n\n';
  const r = reconstructOpenAI(parseSSE(raw));
  assert.equal(r.role, "assistant");
  assert.equal(r.content, "hello");
});

test("openai: empty stream yields empty content and null role", () => {
  const r = reconstructOpenAI(parseSSE("data: [DONE]\n\n"));
  assert.equal(r.content, "");
  assert.equal(r.role, null);
  assert.equal(r.done, true);
});

test("reconstruct: provider 'auto' is treated like auto-detect", () => {
  const raw = 'data: {"object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"x"}}]}\n\ndata: [DONE]\n\n';
  const r = reconstruct(raw, { provider: "auto" });
  assert.equal(r.provider, "openai");
});

test("openai: multiple parallel tool calls keep their order", () => {
  const raw =
    'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"a","function":{"name":"f0","arguments":"{}"}},{"index":1,"id":"b","function":{"name":"f1","arguments":"{}"}}]}}]}\n\n' +
    "data: [DONE]\n\n";
  const r = reconstructOpenAI(parseSSE(raw));
  assert.equal(r.tool_calls.length, 2);
  assert.equal(r.tool_calls[0].name, "f0");
  assert.equal(r.tool_calls[1].name, "f1");
});
