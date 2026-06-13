import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSSE } from "../src/parse.js";
import { reconstructOpenAI } from "../src/openai.js";

const chunk = (obj) => `data: ${JSON.stringify(obj)}\n\n`;

const textStream =
  chunk({
    id: "chatcmpl-1",
    object: "chat.completion.chunk",
    model: "gpt-4o-mini",
    choices: [{ index: 0, delta: { role: "assistant", content: "" } }],
  }) +
  chunk({ choices: [{ index: 0, delta: { content: "Hello" } }] }) +
  chunk({ choices: [{ index: 0, delta: { content: ", world" } }] }) +
  chunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }) +
  "data: [DONE]\n\n";

test("reconstructs assistant text content", () => {
  const r = reconstructOpenAI(parseSSE(textStream));
  assert.equal(r.role, "assistant");
  assert.equal(r.content, "Hello, world");
  assert.equal(r.finish_reason, "stop");
  assert.equal(r.model, "gpt-4o-mini");
  assert.equal(r.id, "chatcmpl-1");
  assert.equal(r.chunks, 4);
  assert.equal(r.done, true);
});

const toolStream =
  chunk({
    choices: [
      {
        index: 0,
        delta: {
          role: "assistant",
          tool_calls: [
            { index: 0, id: "call_1", function: { name: "get_weather", arguments: "" } },
          ],
        },
      },
    ],
  }) +
  chunk({
    choices: [
      { index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '{"city":' } }] } },
    ],
  }) +
  chunk({
    choices: [
      { index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '"Paris"}' } }] } },
    ],
  }) +
  chunk({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] }) +
  "data: [DONE]\n\n";

test("reconstructs and assembles tool call arguments", () => {
  const r = reconstructOpenAI(parseSSE(toolStream));
  assert.equal(r.finish_reason, "tool_calls");
  assert.equal(r.tool_calls.length, 1);
  const tc = r.tool_calls[0];
  assert.equal(tc.id, "call_1");
  assert.equal(tc.name, "get_weather");
  assert.equal(tc.arguments, '{"city":"Paris"}');
  assert.deepEqual(tc.parsed_arguments, { city: "Paris" });
  assert.equal(tc.arguments_valid, true);
});

test("flags invalid tool call arguments JSON", () => {
  const broken =
    chunk({
      choices: [
        {
          index: 0,
          delta: {
            tool_calls: [{ index: 0, id: "c", function: { name: "f", arguments: "{bad" } }],
          },
        },
      ],
    }) + "data: [DONE]\n\n";
  const r = reconstructOpenAI(parseSSE(broken));
  assert.equal(r.tool_calls[0].arguments_valid, false);
  assert.equal(r.tool_calls[0].parsed_arguments, null);
});

test("marks done false when [DONE] missing", () => {
  const noDone = chunk({ choices: [{ index: 0, delta: { content: "hi" } }] });
  const r = reconstructOpenAI(parseSSE(noDone));
  assert.equal(r.done, false);
  assert.equal(r.content, "hi");
});

test("collects usage when present", () => {
  const withUsage =
    chunk({ choices: [{ index: 0, delta: { content: "x" } }] }) +
    chunk({ choices: [], usage: { prompt_tokens: 5, completion_tokens: 1, total_tokens: 6 } }) +
    "data: [DONE]\n\n";
  const r = reconstructOpenAI(parseSSE(withUsage));
  assert.equal(r.usage.total_tokens, 6);
});
