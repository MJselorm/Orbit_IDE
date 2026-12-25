const fs = require("node:fs/promises");
const path = require("node:path");

function redact(value) {
  if (typeof value === "string") {
    return value
      .replace(/(?:bearer\s+)?[A-Za-z0-9._-]{32,}/gi, "[redacted]")
      .slice(0, 5000);
  }
  if (Array.isArray(value)) return value.slice(0, 100).map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).slice(0, 100).map(([key, item]) => [
      key,
      /(key|token|secret|password|credential)/i.test(key) ? "[redacted]" : redact(item)
    ]));
  }
  return value;
}

async function appendDiagnostic(logDirectory, eventType, payload = {}) {
  if (typeof logDirectory !== "string" || !logDirectory) {
    throw new Error("A diagnostic log directory is required.");
  }
  await fs.mkdir(logDirectory, { recursive: true });
  const logPath = path.join(logDirectory, "orbit-diagnostics.jsonl");
  const entry = {
    at: new Date().toISOString(),
    event: eventType,
    payload: redact(payload)
  };
  await fs.appendFile(logPath, `${JSON.stringify(entry)}\n`, { encoding: "utf8", mode: 0o600 });
  return logPath;
}

async function readDiagnostics(logDirectory, limit = 100) {
  const logPath = path.join(logDirectory, "orbit-diagnostics.jsonl");
  try {
    const content = await fs.readFile(logPath, "utf8");
    const lines = content.trim().split(/\r?\n/).filter(Boolean);
    return lines.slice(-Math.max(1, Math.min(limit, 500))).map((line) => JSON.parse(line));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

module.exports = { appendDiagnostic, readDiagnostics, redact };
