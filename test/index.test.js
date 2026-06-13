import { test } from "node:test";
import assert from "node:assert/strict";
import * as lens from "../src/index.js";

test("exposes the public API surface", () => {
  for (const name of [
    "parseSSE",
    "detectProvider",
    "reconstructOpenAI",
    "reconstructAnthropic",
    "reconstruct",
    "validateStream",
  ]) {
    assert.equal(typeof lens[name], "function", `missing export: ${name}`);
  }
});

test("reconstruct auto-detects and decodes an openai stream", () => {
  const raw =
    'data: {"model":"gpt-4o","choices":[{"index":0,"delta":{"role":"assistant","content":"hey"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
  const r = lens.reconstruct(raw);
  assert.equal(r.provider, "openai");
  assert.equal(r.content, "hey");
});

test("reconstruct auto-detects and decodes an anthropic stream", () => {
  const raw =
    'event: message_start\ndata: {"type":"message_start","message":{"id":"m","role":"assistant"}}\n\n' +
    'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n' +
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"yo"}}\n\n' +
    'event: message_stop\ndata: {"type":"message_stop"}\n\n';
  const r = lens.reconstruct(raw);
  assert.equal(r.provider, "anthropic");
  assert.equal(r.content, "yo");
});

test("reconstruct honors an explicit provider override", () => {
  const raw = 'data: {"choices":[{"index":0,"delta":{"content":"forced"}}]}\n\n';
  const r = lens.reconstruct(raw, { provider: "openai" });
  assert.equal(r.provider, "openai");
  assert.equal(r.content, "forced");
});

test("reconstruct throws on unknown provider", () => {
  assert.throws(() => lens.reconstruct("data: nonsense\n\n"), /could not detect/i);
});
