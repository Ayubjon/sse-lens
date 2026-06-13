import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSSE } from "../src/parse.js";
import { detectProvider } from "../src/detect.js";

test("detects anthropic by named events", () => {
  const raw = "event: message_start\ndata: {\"type\":\"message_start\"}\n\n";
  assert.equal(detectProvider(parseSSE(raw)), "anthropic");
});

test("detects anthropic by typed data even without event field", () => {
  const raw = "data: {\"type\":\"content_block_delta\",\"index\":0}\n\n";
  assert.equal(detectProvider(parseSSE(raw)), "anthropic");
});

test("detects openai by chat.completion.chunk object", () => {
  const raw = 'data: {"object":"chat.completion.chunk","choices":[]}\n\n';
  assert.equal(detectProvider(parseSSE(raw)), "openai");
});

test("detects openai by [DONE] sentinel + choices", () => {
  const raw =
    'data: {"choices":[{"delta":{"content":"hi"}}]}\n\ndata: [DONE]\n\n';
  assert.equal(detectProvider(parseSSE(raw)), "openai");
});

test("returns unknown for unrecognizable streams", () => {
  const raw = "data: just some text\n\n";
  assert.equal(detectProvider(parseSSE(raw)), "unknown");
});

test("returns unknown for empty input", () => {
  assert.equal(detectProvider([]), "unknown");
});
