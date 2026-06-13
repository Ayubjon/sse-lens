/**
 * Auto-detect which LLM provider produced a parsed SSE stream.
 *
 * Anthropic streams use named event types (`message_start`, `content_block_*`)
 * and JSON payloads carrying a `type` field. OpenAI Chat Completions streams
 * use unnamed events whose JSON carries `object: "chat.completion.chunk"` and a
 * `choices` array, terminated by a `[DONE]` sentinel.
 *
 * @param {Array<{event: string|null, data: string}>} events
 * @returns {"openai"|"anthropic"|"unknown"}
 */
export function detectProvider(events) {
  if (!Array.isArray(events) || events.length === 0) return "unknown";

  const anthropicTypes = new Set([
    "message_start",
    "content_block_start",
    "content_block_delta",
    "content_block_stop",
    "message_delta",
    "message_stop",
  ]);

  let sawDone = false;
  let sawChoices = false;

  for (const ev of events) {
    if (ev.event && anthropicTypes.has(ev.event)) return "anthropic";

    const data = (ev.data || "").trim();
    if (data === "") continue;
    if (data === "[DONE]") {
      sawDone = true;
      continue;
    }

    let obj;
    try {
      obj = JSON.parse(data);
    } catch {
      continue;
    }

    if (typeof obj.type === "string" && anthropicTypes.has(obj.type)) {
      return "anthropic";
    }
    if (obj.object === "chat.completion.chunk") return "openai";
    if (Array.isArray(obj.choices)) sawChoices = true;
  }

  if (sawChoices || sawDone) return "openai";
  return "unknown";
}
