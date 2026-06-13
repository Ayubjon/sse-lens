/**
 * Human-readable rendering of reconstruction results and validation issues.
 * Colors are ANSI escape codes, disabled when `color` is false or when stdout
 * is not a TTY (the CLI decides).
 */

const C = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

function paint(text, code, on) {
  return on ? `${code}${text}${C.reset}` : text;
}

/**
 * @param {object} result - Output of reconstruct / reconstructOpenAI / reconstructAnthropic.
 * @param {{color?: boolean}} [opts]
 * @returns {string}
 */
export function formatSummary(result, opts = {}) {
  const color = opts.color !== false;
  const lines = [];
  const label = (s) => paint(s, C.dim, color);

  lines.push(
    `${paint("sse-lens", C.bold + C.cyan, color)}  ${label("provider")} ${paint(
      result.provider,
      C.blue,
      color
    )}`
  );

  const meta = [];
  if (result.model) meta.push(`${label("model")} ${result.model}`);
  if (result.id) meta.push(`${label("id")} ${result.id}`);
  const finish = result.finish_reason ?? result.stop_reason;
  if (finish) meta.push(`${label("finish")} ${paint(finish, C.yellow, color)}`);
  if (typeof result.chunks === "number") meta.push(`${label("chunks")} ${result.chunks}`);
  const complete = result.done
    ? paint("complete", C.green, color)
    : paint("INCOMPLETE", C.red, color);
  meta.push(`${label("status")} ${complete}`);
  if (meta.length) lines.push("  " + meta.join("  "));

  if (result.usage) {
    lines.push("  " + label("usage ") + JSON.stringify(result.usage));
  }

  if (result.content) {
    lines.push("");
    lines.push(paint("── content ──", C.dim, color));
    lines.push(result.content);
  }

  const tools = result.tool_calls || result.tool_uses || [];
  if (tools.length) {
    lines.push("");
    lines.push(paint(`── tool calls (${tools.length}) ──`, C.dim, color));
    tools.forEach((t, i) => {
      const name = t.name || "(unnamed)";
      const args = t.arguments !== undefined ? t.arguments : JSON.stringify(t.input);
      const ok =
        t.arguments_valid ?? t.input_valid ?? true
          ? paint("✓", C.green, color)
          : paint("✗ invalid JSON", C.red, color);
      lines.push(`  ${i + 1}. ${paint(name, C.bold, color)} ${ok}`);
      if (t.id) lines.push(`     ${label("id")} ${t.id}`);
      lines.push(`     ${label("args")} ${args}`);
    });
  }

  return lines.join("\n");
}

/**
 * @param {Array<{level: string, code: string, message: string}>} issues
 * @param {{color?: boolean}} [opts]
 * @returns {string}
 */
export function formatIssues(issues, opts = {}) {
  const color = opts.color !== false;
  if (!issues || issues.length === 0) {
    return paint("✓ no issues found", C.green, color);
  }
  const lines = [];
  for (const issue of issues) {
    const isError = issue.level === "error";
    const tag = isError
      ? paint("error  ", C.red, color)
      : paint("warning", C.yellow, color);
    lines.push(`${tag} ${paint(`[${issue.code}]`, C.dim, color)} ${issue.message}`);
  }
  const errors = issues.filter((i) => i.level === "error").length;
  const warnings = issues.length - errors;
  lines.push(paint(`\n${errors} error(s), ${warnings} warning(s)`, C.dim, color));
  return lines.join("\n");
}
