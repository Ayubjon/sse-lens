/**
 * Parse a raw Server-Sent Events (SSE) text capture into structured events.
 *
 * Follows the WHATWG event stream framing rules closely enough for LLM
 * provider streams: events are separated by blank lines, fields are
 * `name: value`, multiple `data:` lines within one event are joined with a
 * newline, and a single optional leading space after the colon is stripped.
 *
 * @param {string} raw - The raw SSE stream text.
 * @returns {Array<{event: string|null, data: string, id: string|null, raw: string}>}
 */
export function parseSSE(raw) {
  if (!raw) return [];

  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");

  const events = [];
  let dataLines = [];
  let eventName = null;
  let id = null;
  let rawLines = [];
  let touched = false;

  const flush = () => {
    if (!touched) return;
    events.push({
      event: eventName,
      data: dataLines.join("\n"),
      id,
      raw: rawLines.join("\n"),
    });
    dataLines = [];
    eventName = null;
    id = null;
    rawLines = [];
    touched = false;
  };

  for (const line of lines) {
    if (line === "") {
      flush();
      continue;
    }
    // Comment line.
    if (line.startsWith(":")) continue;

    rawLines.push(line);
    touched = true;

    const colon = line.indexOf(":");
    let field;
    let value;
    if (colon === -1) {
      field = line;
      value = "";
    } else {
      field = line.slice(0, colon);
      value = line.slice(colon + 1);
      if (value.startsWith(" ")) value = value.slice(1);
    }

    switch (field) {
      case "data":
        dataLines.push(value);
        break;
      case "event":
        eventName = value;
        break;
      case "id":
        id = value;
        break;
      default:
        break; // ignore unknown fields (e.g. retry)
    }
  }

  flush();
  return events;
}
