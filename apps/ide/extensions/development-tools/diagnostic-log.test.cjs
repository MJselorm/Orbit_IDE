const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { appendDiagnostic, readDiagnostics, redact } = require("./diagnostic-log.cjs");

test("redacts credentials and bounded diagnostic values", () => {
  const result = redact({
    apiKey: "secret-value",
    message: "Bearer abcdefghijklmnopqrstuvwxyz0123456789",
    details: { nested: "ok" }
  });
  assert.equal(result.apiKey, "[redacted]");
  assert.doesNotMatch(result.message, /abcdefghijklmnopqrstuvwxyz/);
  assert.equal(result.details.nested, "ok");
});

test("appends and retrieves recent diagnostic events", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-diagnostics-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  await appendDiagnostic(directory, "render-process-gone", { reason: "crashed" });
  const entries = await readDiagnostics(directory);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].event, "render-process-gone");
  assert.equal(entries[0].payload.reason, "crashed");
});
