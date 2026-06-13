import { parseSSE } from "./parse.js";
import { detectProvider } from "./detect.js";
import { reconstructOpenAI } from "./openai.js";
import { reconstructAnthropic } from "./anthropic.js";
import { validateStream } from "./validate.js";

export { parseSSE } from "./parse.js";
export { detectProvider } from "./detect.js";
export { reconstructOpenAI } from "./openai.js";
export { reconstructAnthropic } from "./anthropic.js";
export { validateStream } from "./validate.js";

/**
 * Reconstruct the final message from a raw SSE capture, auto-detecting the
 * provider unless one is supplied.
 *
 * @param {string} raw - Raw SSE stream text.
 * @param {{provider?: "openai"|"anthropic"|"auto"}} [opts]
 * @returns {object} The reconstructed message (shape depends on provider).
 */
export function reconstruct(raw, opts = {}) {
  const events = parseSSE(raw);
  const provider =
    !opts.provider || opts.provider === "auto" ? detectProvider(events) : opts.provider;

  switch (provider) {
    case "openai":
      return reconstructOpenAI(events);
    case "anthropic":
      return reconstructAnthropic(events);
    default:
      throw new Error(
        "sse-lens: could not detect provider; pass { provider: 'openai' | 'anthropic' }"
      );
  }
}

export default {
  parseSSE,
  detectProvider,
  reconstructOpenAI,
  reconstructAnthropic,
  reconstruct,
  validateStream,
};
