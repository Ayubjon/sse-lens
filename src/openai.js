/**
 * Reconstruct the final message from an OpenAI Chat Completions streaming
 * response (SSE). Accepts the parsed event list from `parseSSE`.
 *
 * Handles incremental `content` deltas and `tool_calls` deltas (whose function
 * arguments arrive split across many chunks and must be concatenated by index).
 *
 * @param {Array<{event: string|null, data: string}>} events
 * @returns {{
 *   provider: "openai",
 *   role: string|null,
 *   content: string,
 *   tool_calls: Array<object>,
 *   finish_reason: string|null,
 *   model: string|null,
 *   id: string|null,
 *   usage: object|null,
 *   chunks: number,
 *   done: boolean
 * }}
 */
export function reconstructOpenAI(events) {
  let role = null;
  let content = "";
  let finishReason = null;
  let model = null;
  let id = null;
  let usage = null;
  let chunks = 0;
  let done = false;

  // Tool calls accumulated by their `index`.
  const toolMap = new Map();

  for (const ev of events) {
    const data = ev.data.trim();
    if (data === "") continue;
    if (data === "[DONE]") {
      done = true;
      continue;
    }

    let chunk;
    try {
      chunk = JSON.parse(data);
    } catch {
      continue; // malformed chunks are surfaced by the validator, not here
    }
    chunks++;

    if (chunk.id && !id) id = chunk.id;
    if (chunk.model && !model) model = chunk.model;
    if (chunk.usage) usage = chunk.usage;

    const choice = (chunk.choices && chunk.choices[0]) || null;
    if (!choice) continue;

    if (choice.finish_reason) finishReason = choice.finish_reason;

    const delta = choice.delta || {};
    if (delta.role) role = delta.role;
    if (typeof delta.content === "string") content += delta.content;

    if (Array.isArray(delta.tool_calls)) {
      for (const tc of delta.tool_calls) {
        const index = tc.index ?? 0;
        let acc = toolMap.get(index);
        if (!acc) {
          acc = { index, id: null, name: null, arguments: "" };
          toolMap.set(index, acc);
        }
        if (tc.id) acc.id = tc.id;
        if (tc.function) {
          if (tc.function.name) acc.name = tc.function.name;
          if (typeof tc.function.arguments === "string") {
            acc.arguments += tc.function.arguments;
          }
        }
      }
    }
  }

  const tool_calls = [...toolMap.values()]
    .sort((a, b) => a.index - b.index)
    .map((tc) => {
      let parsed = null;
      let valid = false;
      if (tc.arguments !== "") {
        try {
          parsed = JSON.parse(tc.arguments);
          valid = true;
        } catch {
          valid = false;
        }
      } else {
        valid = true; // no-arg tool call is valid
      }
      return {
        id: tc.id,
        name: tc.name,
        arguments: tc.arguments,
        parsed_arguments: parsed,
        arguments_valid: valid,
      };
    });

  return {
    provider: "openai",
    role: role || (content || tool_calls.length ? "assistant" : null),
    content,
    tool_calls,
    finish_reason: finishReason,
    model,
    id,
    usage,
    chunks,
    done,
  };
}
