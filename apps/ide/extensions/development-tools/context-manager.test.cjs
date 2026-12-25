const assert = require("node:assert/strict");
const test = require("node:test");
const { buildContextEnvelope, recentCorrections, sourceReference } = require("./context-manager.cjs");

test("combines bounded source references and prioritizes latest corrections", () => {
  const envelope = buildContextEnvelope({
    message: "Review the implementation",
    textAttachments: [{ name: "src/app.ts", content: "export const answer = 42;" }],
    projectContext: { name: "Project context", content: "Relevant code at src/app.ts:1" },
    messages: [
      { role: "user", content: "Use tabs" },
      { role: "assistant", content: "Okay" },
      { role: "user", content: "Correction: use spaces instead" }
    ]
  });
  assert.match(envelope.context, /SOURCE: src\/app\.ts/);
  assert.match(envelope.context, /SOURCE: Project context/);
  assert.deepEqual(envelope.corrections, ["Correction: use spaces instead"]);
});

test("creates stable source labels and ignores invalid attachment bodies", () => {
  assert.equal(sourceReference("src/index.ts", "const x = 1"), "SOURCE: src/index.ts\nconst x = 1");
  assert.equal(sourceReference("", null), "SOURCE: attachment\n");
});

test("extracts only recent correction instructions", () => {
  const corrections = recentCorrections([
    { role: "user", content: "Add validation" },
    { role: "assistant", content: "Done" },
    { role: "user", content: "Actually, return a boolean" },
    { role: "user", content: "I meant a promise" }
  ]);
  assert.deepEqual(corrections, ["Actually, return a boolean", "I meant a promise"]);
});
