import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArgs } from "../src/cli.js";

test("defaults", () => {
  const a = parseArgs([]);
  assert.equal(a.provider, "auto");
  assert.equal(a.json, false);
  assert.equal(a.validate, false);
  assert.equal(a.file, null);
});

test("parses a file argument", () => {
  const a = parseArgs(["capture.txt"]);
  assert.equal(a.file, "capture.txt");
});

test("parses --provider with equals and space forms", () => {
  assert.equal(parseArgs(["--provider=openai"]).provider, "openai");
  assert.equal(parseArgs(["--provider", "anthropic"]).provider, "anthropic");
});

test("parses boolean flags and aliases", () => {
  const a = parseArgs(["--json", "--validate"]);
  assert.equal(a.json, true);
  assert.equal(a.validate, true);
  assert.equal(parseArgs(["-j"]).json, true);
  assert.equal(parseArgs(["-V"]).validate, true);
});

test("parses help and version", () => {
  assert.equal(parseArgs(["--help"]).help, true);
  assert.equal(parseArgs(["-h"]).help, true);
  assert.equal(parseArgs(["--version"]).version, true);
});

test("parses --no-color", () => {
  assert.equal(parseArgs(["--no-color"]).color, false);
});

test("rejects unknown provider", () => {
  assert.throws(() => parseArgs(["--provider", "grok"]), /provider/i);
});
