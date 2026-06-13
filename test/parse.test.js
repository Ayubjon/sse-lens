import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSSE } from "../src/parse.js";

test("parses a single data event", () => {
  const events = parseSSE("data: hello\n\n");
  assert.equal(events.length, 1);
  assert.equal(events[0].data, "hello");
  assert.equal(events[0].event, null);
});

test("joins multiple data lines with newline", () => {
  const events = parseSSE("data: line1\ndata: line2\n\n");
  assert.equal(events.length, 1);
  assert.equal(events[0].data, "line1\nline2");
});

test("captures event and id fields", () => {
  const raw = "event: message_start\nid: 42\ndata: {\"x\":1}\n\n";
  const events = parseSSE(raw);
  assert.equal(events[0].event, "message_start");
  assert.equal(events[0].id, "42");
  assert.equal(events[0].data, '{"x":1}');
});

test("ignores comment lines starting with colon", () => {
  const events = parseSSE(": this is a comment\ndata: real\n\n");
  assert.equal(events.length, 1);
  assert.equal(events[0].data, "real");
});

test("handles multiple events separated by blank lines", () => {
  const raw = "data: a\n\ndata: b\n\ndata: [DONE]\n\n";
  const events = parseSSE(raw);
  assert.equal(events.length, 3);
  assert.deepEqual(events.map((e) => e.data), ["a", "b", "[DONE]"]);
});

test("tolerates CRLF line endings", () => {
  const events = parseSSE("event: ping\r\ndata: x\r\n\r\n");
  assert.equal(events[0].event, "ping");
  assert.equal(events[0].data, "x");
});

test("trims only a single leading space after the colon", () => {
  const events = parseSSE("data:  two-spaces\n\n");
  assert.equal(events[0].data, " two-spaces");
});

test("returns empty array for empty input", () => {
  assert.deepEqual(parseSSE(""), []);
});

test("captures a trailing event without final blank line", () => {
  const events = parseSSE("data: tail");
  assert.equal(events.length, 1);
  assert.equal(events[0].data, "tail");
});
