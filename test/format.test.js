import { test } from "node:test";
import assert from "node:assert/strict";
import { reconstruct, validateStream } from "../src/index.js";
import { formatSummary, formatIssues } from "../src/format.js";

const openaiRaw =
  'data: {"id":"chatcmpl-1","model":"gpt-4o","choices":[{"index":0,"delta":{"role":"assistant","content":"Hi"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';

test("formatSummary renders provider, model and content", () => {
  const out = formatSummary(reconstruct(openaiRaw), { color: false });
  assert.match(out, /openai/);
  assert.match(out, /gpt-4o/);
  assert.match(out, /Hi/);
  assert.match(out, /stop/);
});

test("formatSummary shows tool calls", () => {
  const raw =
    'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"c","function":{"name":"f","arguments":"{\\"a\\":1}"}}]},"finish_reason":"tool_calls"}]}\n\ndata: [DONE]\n\n';
  const out = formatSummary(reconstruct(raw), { color: false });
  assert.match(out, /Tool call/i);
  assert.match(out, /f/);
});

test("formatIssues returns clean message when no issues", () => {
  const out = formatIssues([], { color: false });
  assert.match(out, /no issues/i);
});

test("formatIssues lists errors and warnings", () => {
  const issues = validateStream("data: {bad}\n\n", { provider: "openai" });
  const out = formatIssues(issues, { color: false });
  assert.match(out, /malformed-json/);
});
