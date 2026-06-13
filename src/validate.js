import { parseSSE } from "./parse.js";
import { detectProvider } from "./detect.js";

/**
 * Validate the integrity of a raw SSE stream capture and return a list of
 * issues. Catches the failure modes that make streamed LLM responses hard to
 * debug: malformed JSON chunks, missing terminators, error events, unbalanced
 * content blocks, and tool-call argument JSON that never finished.
 *
 * @param {string} raw - The raw SSE text.
 * @param {{provider?: "openai"|"anthropic"|"auto"}} [opts]
 * @returns {Array<{level: "error"|"warning", code: string, message: string, eventIndex?: number}>}
 */
export function validateStream(raw, opts = {}) {
  const issues = [];

  if (!raw || raw.trim() === "") {
    issues.push({ level: "error", code: "empty-stream", message: "Stream is empty." });
    return issues;
  }

  const events = parseSSE(raw);
  if (events.length === 0) {
    issues.push({ level: "error", code: "empty-stream", message: "No SSE events found." });
    return issues;
  }

  const provider =
    !opts.provider || opts.provider === "auto" ? detectProvider(events) : opts.provider;

  let sawDone = false;
  let sawMessageStop = false;
  let blockStarts = 0;
  let blockStops = 0;
  const toolBuffers = new Map();
  const openToolBlocks = new Set();

  events.forEach((ev, i) => {
    const data = (ev.data || "").trim();

    if (ev.event === "error") {
      issues.push({
        level: "error",
        code: "stream-error",
        message: "Stream contains an `error` event.",
        eventIndex: i,
      });
    }

    if (data === "") {
      issues.push({
        level: "warning",
        code: "empty-data",
        message: "Event has no data payload.",
        eventIndex: i,
      });
      return;
    }
    if (data === "[DONE]") {
      sawDone = true;
      return;
    }

    let obj;
    try {
      obj = JSON.parse(data);
    } catch {
      issues.push({
        level: "error",
        code: "malformed-json",
        message: `Event #${i} has a data payload that is not valid JSON.`,
        eventIndex: i,
      });
      return;
    }

    const type = obj.type || ev.event;

    if (type === "error" || obj.error) {
      issues.push({
        level: "error",
        code: "stream-error",
        message: `Stream error event: ${
          (obj.error && obj.error.message) || "unknown error"
        }`,
        eventIndex: i,
      });
    }

    if (type === "message_stop") sawMessageStop = true;
    if (type === "content_block_start") {
      blockStarts++;
      const cb = obj.content_block || {};
      if (cb.type === "tool_use") {
        toolBuffers.set(obj.index, "");
        openToolBlocks.add(obj.index);
      }
    }
    if (type === "content_block_stop") {
      blockStops++;
      openToolBlocks.delete(obj.index);
    }
    if (type === "content_block_delta") {
      const d = obj.delta || {};
      if (d.type === "input_json_delta" && typeof d.partial_json === "string") {
        toolBuffers.set(obj.index, (toolBuffers.get(obj.index) || "") + d.partial_json);
      }
    }
  });

  if (provider === "openai" && !sawDone) {
    issues.push({
      level: "warning",
      code: "missing-done",
      message: "OpenAI stream is missing the terminating `data: [DONE]` event.",
    });
  }

  if (provider === "anthropic") {
    if (!sawMessageStop) {
      issues.push({
        level: "warning",
        code: "missing-message-stop",
        message: "Anthropic stream is missing the terminating `message_stop` event.",
      });
    }
    if (blockStarts !== blockStops) {
      issues.push({
        level: "warning",
        code: "unbalanced-content-block",
        message: `Unbalanced content blocks: ${blockStarts} started, ${blockStops} stopped.`,
      });
    }
    for (const [index, buffer] of toolBuffers) {
      if (buffer === "") continue;
      try {
        JSON.parse(buffer);
      } catch {
        issues.push({
          level: "error",
          code: "incomplete-tool-json",
          message: `Tool call input JSON for content block #${index} is incomplete or invalid.`,
        });
      }
    }
  }

  return issues;
}
