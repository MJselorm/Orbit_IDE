const assert = require("node:assert/strict");
const test = require("node:test");
const { parseInline, parseMarkdown } = require("./src/components/markdown-parser.cjs");

test("parses Markdown paragraphs, headings, lists, and fenced code blocks", () => {
  const blocks = parseMarkdown("# Result\n\nA **bold** word and `inline` code.\n\n- first\n- second\n\n```ts\nconst answer = 42;\n```");
  assert.deepEqual(blocks.map(({ type }) => type), ["heading", "paragraph", "list", "code"]);
  assert.deepEqual(blocks[0], { type: "heading", level: 1, content: "Result" });
  assert.deepEqual(blocks[2], { type: "list", ordered: false, items: ["first", "second"] });
  assert.deepEqual(blocks[3], { type: "code", language: "ts", content: "const answer = 42;" });
  assert.deepEqual(parseInline(blocks[1].content).map(({ type }) => type), ["text", "strong", "text", "code", "text"]);
});

test("keeps raw HTML as text and rejects unsafe Markdown link schemes", () => {
  const tokens = parseInline("<script>alert(1)</script> [safe](https://example.com) [unsafe](javascript:alert(1))");
  assert.equal(tokens.some((token) => token.type === "link" && token.href.startsWith("javascript:")), false);
  assert.equal(tokens.find((token) => token.type === "link")?.href, "https://example.com/");
  assert.equal(tokens.some((token) => token.type === "text" && token.content.includes("<script>")), true);
  assert.equal(tokens.some((token) => token.type === "text" && token.content.includes("[unsafe]")), true);
});
