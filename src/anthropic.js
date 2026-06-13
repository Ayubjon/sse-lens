/**
 * Reconstruct the final message from an Anthropic Messages API streaming
 * response (SSE). Accepts the parsed event list from `parseSSE`.
 *
 * Anthropic streams a sequence of typed events: `message_start`,
 * `content_block_start`, `content_block_delta` (text_delta or input_json_delta),
 * `content_block_stop`, `message_delta`, `message_stop`. Text deltas are
 * concatenated per content block; tool_use inputs arrive as `partial_json`
 * fragments that must be concatenated and parsed once.
 *
 * @param {Array<{event: string|null, data: string}>} events
 * @returns {{
 *   provider: "anthropic",
 *   role: string|null,
 *   model: string|null,
 *   id: string|null,
 *   content: string,
 *   blocks: Array<object>,
 *   tool_uses: Array<object>,
 *   stop_reason: string|null,
 *   usage: object|null,
 *   chunks: number,
 *   done: boolean
 * }}
 */
export function reconstructAnthropic(events) {
  let role = null;
  let model = null;
  let id = null;
  let stopReason = null;
  let usage = null;
  let chunks = 0;
  let done = false;

  // Content blocks accumulated by their `index`.
  const blockMap = new Map();

  for (const ev of events) {
    const data = ev.data.trim();
    if (data === "") continue;

    let obj;
    try {
      obj = JSON.parse(data);
    } catch {
      continue; // malformed payloads are surfaced by the validator
    }
    chunks++;

    const type = obj.type || ev.event;

    switch (type) {
      case "message_start": {
        const m = obj.message || {};
        if (m.id) id = m.id;
        if (m.model) model = m.model;
        if (m.role) role = m.role;
        if (m.usage) usage = { ...m.usage };
        break;
      }
      case "content_block_start": {
        const cb = obj.content_block || {};
        blockMap.set(obj.index, {
          index: obj.index,
          type: cb.type || "text",
          text: cb.type === "text" ? cb.text || "" : "",
          id: cb.id || null,
          name: cb.name || null,
          jsonBuffer: "",
        });
        break;
      }
      case "content_block_delta": {
        const b = blockMap.get(obj.index);
        if (!b) break;
        const d = obj.delta || {};
        if (d.type === "text_delta" && typeof d.text === "string") {
          b.text += d.text;
        } else if (d.type === "input_json_delta" && typeof d.partial_json === "string") {
          b.jsonBuffer += d.partial_json;
        }
        break;
      }
      case "message_delta": {
        if (obj.delta && obj.delta.stop_reason) stopReason = obj.delta.stop_reason;
        if (obj.usage) usage = { ...(usage || {}), ...obj.usage };
        break;
      }
      case "message_stop":
        done = true;
        break;
      default:
        break;
    }
  }

  const blocks = [...blockMap.values()].sort((a, b) => a.index - b.index);
  const tool_uses = [];
  let content = "";

  const normalized = blocks.map((b) => {
    if (b.type === "text") {
      content += b.text;
      return { index: b.index, type: "text", text: b.text };
    }
    // tool_use
    let input = null;
    let valid = false;
    if (b.jsonBuffer === "") {
      input = {};
      valid = true;
    } else {
      try {
        input = JSON.parse(b.jsonBuffer);
        valid = true;
      } catch {
        valid = false;
      }
    }
    const tu = {
      index: b.index,
      type: "tool_use",
      id: b.id,
      name: b.name,
      input,
      input_valid: valid,
    };
    tool_uses.push(tu);
    return tu;
  });

  return {
    provider: "anthropic",
    role,
    model,
    id,
    content,
    blocks: normalized,
    tool_uses,
    stop_reason: stopReason,
    usage,
    chunks,
    done,
  };
}
