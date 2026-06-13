import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSSE } from "../src/parse.js";
import { reconstructAnthropic } from "../src/anthropic.js";

const ev = (name, obj) => `event: ${name}\ndata: ${JSON.stringify(obj)}\n\n`;

const textStream =
  ev("message_start", {
    type: "message_start",
    message: { id: "msg_1", model: "claude-3-5-sonnet", role: "assistant", usage: { input_tokens: 10, output_tokens: 0 } },
  }) +
  ev("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }) +
  ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hi " } }) +
  ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "there" } }) +
  ev("content_block_stop", { type: "content_block_stop", index: 0 }) +
  ev("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 5 } }) +
  ev("message_stop", { type: "message_stop" });

test("reconstructs anthropic text message", () => {
  const r = reconstructAnthropic(parseSSE(textStream));
  assert.equal(r.role, "assistant");
  assert.equal(r.model, "claude-3-5-sonnet");
  assert.equal(r.id, "msg_1");
  assert.equal(r.content, "Hi there");
  assert.equal(r.stop_reason, "end_turn");
  assert.equal(r.done, true);
  assert.equal(r.blocks.length, 1);
  assert.equal(r.usage.output_tokens, 5);
  assert.equal(r.usage.input_tokens, 10);
});

const toolStream =
  ev("message_start", { type: "message_start", message: { id: "msg_2", model: "claude-3-5-sonnet", role: "assistant" } }) +
  ev("content_block_start", {
    type: "content_block_start",
    index: 0,
    content_block: { type: "tool_use", id: "toolu_1", name: "get_weather", input: {} },
  }) +
  ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"city":' } }) +
  ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '"Berlin"}' } }) +
  ev("content_block_stop", { type: "content_block_stop", index: 0 }) +
  ev("message_delta", { type: "message_delta", delta: { stop_reason: "tool_use" } }) +
  ev("message_stop", { type: "message_stop" });

test("reconstructs anthropic tool_use input from partial_json", () => {
  const r = reconstructAnthropic(parseSSE(toolStream));
  assert.equal(r.stop_reason, "tool_use");
  assert.equal(r.tool_uses.length, 1);
  const tu = r.tool_uses[0];
  assert.equal(tu.id, "toolu_1");
  assert.equal(tu.name, "get_weather");
  assert.deepEqual(tu.input, { city: "Berlin" });
  assert.equal(tu.input_valid, true);
});

test("flags incomplete tool_use json", () => {
  const broken =
    ev("message_start", { type: "message_start", message: { id: "m", role: "assistant" } }) +
    ev("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "t", name: "f", input: {} } }) +
    ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"a":' } });
  const r = reconstructAnthropic(parseSSE(broken));
  assert.equal(r.tool_uses[0].input_valid, false);
  assert.equal(r.done, false);
});

test("handles multiple text blocks in order", () => {
  const multi =
    ev("message_start", { type: "message_start", message: { id: "m", role: "assistant" } }) +
    ev("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }) +
    ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "A" } }) +
    ev("content_block_stop", { type: "content_block_stop", index: 0 }) +
    ev("content_block_start", { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } }) +
    ev("content_block_delta", { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "B" } }) +
    ev("content_block_stop", { type: "content_block_stop", index: 1 }) +
    ev("message_stop", { type: "message_stop" });
  const r = reconstructAnthropic(parseSSE(multi));
  assert.equal(r.content, "AB");
  assert.equal(r.blocks.length, 2);
});
