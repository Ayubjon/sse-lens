import { readFileSync } from "node:fs";
import { reconstruct, validateStream, detectProvider, parseSSE } from "./index.js";
import { formatSummary, formatIssues } from "./format.js";

const PROVIDERS = new Set(["auto", "openai", "anthropic"]);

export const HELP = `sse-lens — decode, reconstruct & validate captured LLM streaming (SSE) responses

USAGE
  sse-lens [file] [options]
  cat capture.txt | sse-lens

  Reads a raw Server-Sent Events capture (e.g. from \`curl -N ...\`) from a file
  or stdin, then reconstructs the final OpenAI / Anthropic message.

OPTIONS
  --provider <p>   Force provider: auto (default), openai, anthropic
  -j, --json       Output the reconstructed message as JSON
  -V, --validate   Validate stream integrity and report issues
      --no-color   Disable ANSI colors
  -h, --help       Show this help
      --version    Show version

EXAMPLES
  sse-lens capture.txt
  curl -N https://api.openai.com/v1/chat/completions ... | sse-lens
  sse-lens capture.txt --validate
  sse-lens capture.txt --json | jq .content
`;

/**
 * Parse CLI argv (without node/script) into an options object.
 * @param {string[]} argv
 */
export function parseArgs(argv) {
  const opts = {
    file: null,
    provider: "auto",
    json: false,
    validate: false,
    color: true,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--version") opts.version = true;
    else if (arg === "--json" || arg === "-j") opts.json = true;
    else if (arg === "--validate" || arg === "-V") opts.validate = true;
    else if (arg === "--no-color") opts.color = false;
    else if (arg.startsWith("--provider=")) {
      opts.provider = arg.slice("--provider=".length);
    } else if (arg === "--provider") {
      opts.provider = argv[++i];
    } else if (arg.startsWith("-") && arg !== "-") {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      opts.file = arg;
    }
  }

  if (!PROVIDERS.has(opts.provider)) {
    throw new Error(
      `Invalid provider "${opts.provider}". Use one of: auto, openai, anthropic.`
    );
  }
  return opts;
}

function readInput(file) {
  if (file) return readFileSync(file, "utf8");
  return readFileSync(0, "utf8"); // stdin
}

/**
 * Run the CLI.
 * @param {string[]} argv - process.argv.slice(2)
 * @param {{stdout?: Function, stderr?: Function, version?: string}} [io]
 * @returns {number} exit code
 */
export function run(argv, io = {}) {
  const out = io.stdout || ((s) => process.stdout.write(s + "\n"));
  const err = io.stderr || ((s) => process.stderr.write(s + "\n"));
  const version = io.version || "0.0.0";

  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    err(e.message);
    return 2;
  }

  if (opts.help) {
    out(HELP);
    return 0;
  }
  if (opts.version) {
    out(version);
    return 0;
  }

  let raw;
  try {
    raw = readInput(opts.file);
  } catch (e) {
    err(`sse-lens: cannot read input (${e.message})`);
    return 2;
  }

  const color = opts.color && process.stdout.isTTY;

  if (opts.validate) {
    const issues = validateStream(raw, { provider: opts.provider });
    if (opts.json) {
      out(JSON.stringify(issues, null, 2));
    } else {
      out(formatIssues(issues, { color }));
    }
    return issues.some((i) => i.level === "error") ? 1 : 0;
  }

  const events = parseSSE(raw);
  const provider =
    opts.provider === "auto" ? detectProvider(events) : opts.provider;
  if (provider === "unknown") {
    err(
      "sse-lens: could not detect provider. Use --provider openai|anthropic."
    );
    return 2;
  }

  let result;
  try {
    result = reconstruct(raw, { provider });
  } catch (e) {
    err(`sse-lens: ${e.message}`);
    return 2;
  }

  if (opts.json) {
    out(JSON.stringify(result, null, 2));
  } else {
    out(formatSummary(result, { color }));
  }
  return result.done ? 0 : 1;
}
