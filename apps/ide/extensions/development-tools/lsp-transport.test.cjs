const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createLspTransport } = require("./lsp-transport.cjs");

function frame(message) {
  const body = Buffer.from(JSON.stringify(message), "utf8");
  return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`), body]);
}

test("parses partial headers and bodies and multiple coalesced JSON-RPC messages", () => {
  const received = [];
  const errors = [];
  const transport = createLspTransport({
    write: () => {},
    onMessage: (message) => received.push(message),
    onError: (error) => errors.push(error)
  });
  const first = frame({ jsonrpc: "2.0", id: 1, method: "initialize" });
  const second = frame({ jsonrpc: "2.0", method: "initialized" });
  const combined = Buffer.concat([first, second]);

  transport.accept(combined.subarray(0, 9));
  transport.accept(combined.subarray(9, first.length + 2));
  transport.accept(combined.subarray(first.length + 2));

  assert.deepEqual(received, [
    { jsonrpc: "2.0", id: 1, method: "initialize" },
    { jsonrpc: "2.0", method: "initialized" }
  ]);
  assert.deepEqual(errors, []);
});

test("uses UTF-8 byte length when encoding messages", () => {
  let written;
  const transport = createLspTransport({
    write: (data) => { written = data; },
    onMessage: () => {},
    onError: () => {}
  });
  const message = { jsonrpc: "2.0", method: "window/logMessage", params: { message: "café 🧪" } };
  transport.send(message);

  const separator = written.indexOf("\r\n\r\n");
  const contentLength = Number(written.subarray(0, separator).toString("ascii").split(":")[1].trim());
  const body = written.subarray(separator + 4);
  assert.equal(contentLength, body.length);
  assert.deepEqual(JSON.parse(body.toString("utf8")), message);
});

test("rejects malformed, duplicate, zero-length, and oversized frames explicitly", () => {
  for (const header of [
    "Content-Length: nope\r\n\r\n{}",
    "Content-Length: 2\r\ncontent-length: 2\r\n\r\n{}",
    "Content-Length: 0\r\n\r\n",
    "Content-Length: 9\r\n\r\n123456789"
  ]) {
    const errors = [];
    const transport = createLspTransport({
      write: () => {},
      onMessage: () => {},
      onError: (error) => errors.push(error),
      maxMessageBytes: 8
    });
    transport.accept(Buffer.from(header));
    assert.equal(errors.length, 1);
    assert.match(errors[0].message, /Content-Length/);
    assert.equal(transport.disposed, true);
  }
});

test("rejects invalid JSON and oversized headers", () => {
  const errors = [];
  const transport = createLspTransport({
    write: () => {},
    onMessage: () => {},
    onError: (error) => errors.push(error),
    maxMessageBytes: 32
  });
  transport.accept(Buffer.from("Content-Length: 1\r\n\r\n{"));
  assert.match(errors[0].message, /Invalid JSON/);

  const headerErrors = [];
  const headerTransport = createLspTransport({
    write: () => {},
    onMessage: () => {},
    onError: (error) => headerErrors.push(error)
  });
  headerTransport.accept(Buffer.alloc(8 * 1024 + 1, 0x41));
  assert.match(headerErrors[0].message, /header exceeds/);
});

test("enforces outgoing message limits and closed state", () => {
  assert.throws(() => createLspTransport({
    write: () => {},
    onMessage: () => {},
    onError: () => {},
    maxMessageBytes: Number.MAX_SAFE_INTEGER
  }), /maximum message size must be between/);

  const transport = createLspTransport({
    write: () => {},
    onMessage: () => {},
    onError: () => {},
    maxMessageBytes: 4
  });
  assert.throws(() => transport.send({ value: "long" }), /exceeds/);
  assert.throws(() => transport.accept({}), /must be a Buffer/);
  transport.dispose();
  assert.throws(() => transport.send({}), /closed/);
});
