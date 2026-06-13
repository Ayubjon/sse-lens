# sse-lens

> Decode, reconstruct and validate captured **OpenAI / Anthropic streaming (SSE)** responses — offline, with zero dependencies.

![sse-lens demo](assets/demo.svg)

When an LLM streams its answer over Server-Sent Events, the real message is scattered across dozens of tiny `data:` chunks — and tool-call arguments arrive split mid-JSON. When a stream breaks (truncated answer, half-finished tool call, missing terminator), staring at the raw chunks tells you almost nothing.

**sse-lens** takes a raw SSE capture (e.g. saved from `curl -N`) and reassembles the final message: text content, tool calls with concatenated arguments, finish reason, usage, and whether the stream actually completed. It also **validates** the stream and points at exactly what went wrong.

- 🔌 **Zero dependencies** — pure ESM JavaScript, runs anywhere Node 18+ runs.
- 🤝 **OpenAI + Anthropic** — auto-detects the provider; handles both chat-completion chunks and Anthropic typed events.
- 🛠 **Tool-call aware** — stitches `tool_calls` / `tool_use` argument fragments back into valid JSON and flags the ones that never finished.
- 🚑 **Validator** — catches malformed chunks, missing `[DONE]` / `message_stop`, unbalanced content blocks, error events, and incomplete tool JSON.
- 📦 **CLI _and_ library** — pipe captures on the command line or `import` the pure functions.

## Install

```bash
# one-off, no install
npx sse-lens capture.sse

# or globally
npm install -g sse-lens
```

Or just clone and run it — there's nothing to build:

```bash
git clone https://github.com/Ayubjon/sse-lens.git
cd sse-lens && node bin/sse-lens.js examples/openai-tool-call.sse
```

## Usage (CLI)

```bash
# Reconstruct the final message from a saved capture
sse-lens capture.sse

# Pipe a live stream straight in
curl -N https://api.openai.com/v1/chat/completions -H "..." -d '...' | sse-lens

# Validate stream integrity (exit code 1 if any errors)
sse-lens capture.sse --validate

# Machine-readable output
sse-lens capture.sse --json | jq .content
```

### Options

| Flag | Description |
|------|-------------|
| `--provider <p>` | Force provider: `auto` (default), `openai`, `anthropic` |
| `-j, --json` | Output the reconstructed message (or issues) as JSON |
| `-V, --validate` | Validate stream integrity and report issues |
| `--no-color` | Disable ANSI colors |
| `-h, --help` | Show help |
| `--version` | Show version |

### Example

```console
$ sse-lens examples/openai-tool-call.sse

sse-lens  provider openai
  model gpt-4o-mini  finish tool_calls  chunks 6  status complete

── content ──
Let me check the weather.

── tool calls (1) ──
  1. get_weather ✓
     id call_42
     args {"city":"Paris"}
```

A truncated capture is caught immediately:

```console
$ sse-lens examples/broken-openai.sse --validate
error   [malformed-json] Event #1 has a data payload that is not valid JSON.
warning [missing-done] OpenAI stream is missing the terminating `data: [DONE]` event.

1 error(s), 1 warning(s)
```

## Usage (library)

```js
import { reconstruct, validateStream, parseSSE } from "sse-lens";

const raw = await fs.readFile("capture.sse", "utf8");

// Auto-detects OpenAI vs Anthropic
const message = reconstruct(raw);
console.log(message.content);        // full assistant text
console.log(message.tool_calls);     // [{ id, name, arguments, parsed_arguments, arguments_valid }]
console.log(message.done);           // did the stream terminate cleanly?

// Validate before trusting it
const issues = validateStream(raw);
// [{ level: 'error', code: 'incomplete-tool-json', message: '...' }]

// Low-level: just parse the raw frames
const events = parseSSE(raw);        // [{ event, data, id, raw }]
```

### API

| Export | Description |
|--------|-------------|
| `parseSSE(raw)` | Parse raw SSE text into `{ event, data, id, raw }[]`. |
| `detectProvider(events)` | `"openai" \| "anthropic" \| "unknown"`. |
| `reconstruct(raw, opts?)` | Auto-detect and reconstruct the final message. |
| `reconstructOpenAI(events)` | Reconstruct an OpenAI Chat Completions stream. |
| `reconstructAnthropic(events)` | Reconstruct an Anthropic Messages stream. |
| `validateStream(raw, opts?)` | Return a list of integrity issues. |

## How it works

```
raw SSE text ──▶ parseSSE ──▶ detectProvider ──▶ reconstruct{OpenAI|Anthropic}
                    │                                      │
                    └────────────▶ validateStream ────────┘
```

`reconstruct` walks the parsed events, concatenates content deltas, and stitches
tool-call argument fragments (OpenAI `function.arguments`, Anthropic
`input_json_delta.partial_json`) back into a single string, then parses it so you
can see whether the model actually produced valid arguments.

## Development

```bash
node --test        # run the test suite (48 tests, zero deps)
```

## License

MIT © 2026 Ayubjon

## Support

This tool is free and open source. If it saved you some debugging time, an optional tip is always welcome (never required):

- **USDT — Ethereum (ERC-20):** `0xad39bdf2df0b8dd6991150fcea0a156150ed19b8`
- Verify: <https://etherscan.io/address/0xad39bdf2df0b8dd6991150fcea0a156150ed19b8>

⚠️ Please send only on the **Ethereum (ERC-20)** network.
