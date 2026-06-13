import { test } from "node:test";
import assert from "node:assert/strict";
import { validateStream } from "../src/validate.js";

const codes = (issues) => issues.map((i) => i.code);

test("clean openai stream has no errors", () => {
  const raw =
    'data: {"choices":[{"index":0,"delta":{"content":"hi"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
  const issues = validateStream(raw);
  assert.equal(issues.filter((i) => i.level === "error").length, 0);
});

test("flags malformed JSON in a data event", () => {
  const raw = "data: {not json}\n\ndata: [DONE]\n\n";
  const issues = validateStream(raw);
  assert.ok(codes(issues).includes("malformed-json"));
});

test("flags missing [DONE] for openai", () => {
  const raw = 'data: {"choices":[{"index":0,"delta":{"content":"hi"}}]}\n\n';
  const issues = validateStream(raw, { provider: "openai" });
  assert.ok(codes(issues).includes("missing-done"));
});

test("flags missing message_stop for anthropic", () => {
  const raw =
    'event: message_start\ndata: {"type":"message_start","message":{"id":"m"}}\n\n';
  const issues = validateStream(raw, { provider: "anthropic" });
  assert.ok(codes(issues).includes("missing-message-stop"));
});

test("flags unbalanced content blocks for anthropic", () => {
  const raw =
    'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text"}}\n\n' +
    'event: message_stop\ndata: {"type":"message_stop"}\n\n';
  const issues = validateStream(raw, { provider: "anthropic" });
  assert.ok(codes(issues).includes("unbalanced-content-block"));
});

test("flags incomplete tool_use json for anthropic", () => {
  const raw =
    'event: message_start\ndata: {"type":"message_start","message":{"id":"m"}}\n\n' +
    'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"t","name":"f"}}\n\n' +
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"{\\"a\\":"}}\n\n' +
    'event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n' +
    'event: message_stop\ndata: {"type":"message_stop"}\n\n';
  const issues = validateStream(raw, { provider: "anthropic" });
  assert.ok(codes(issues).includes("incomplete-tool-json"));
});

test("flags empty stream", () => {
  const issues = validateStream("");
  assert.ok(codes(issues).includes("empty-stream"));
});

test("flags error event payloads", () => {
  const raw = 'event: error\ndata: {"type":"error","error":{"message":"overloaded"}}\n\n';
  const issues = validateStream(raw);
  assert.ok(codes(issues).includes("stream-error"));
});
