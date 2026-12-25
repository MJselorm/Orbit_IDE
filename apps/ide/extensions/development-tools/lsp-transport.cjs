const DEFAULT_MAX_MESSAGE_BYTES = 8 * 1024 * 1024;
const MAX_HEADER_BYTES = 8 * 1024;

function createLspTransport({ write, onMessage, onError, maxMessageBytes = DEFAULT_MAX_MESSAGE_BYTES }) {
  if (typeof write !== "function" || typeof onMessage !== "function" || typeof onError !== "function") {
    throw new TypeError("LSP transport requires write, onMessage, and onError functions.");
  }
  if (!Number.isSafeInteger(maxMessageBytes) || maxMessageBytes < 1 || maxMessageBytes > DEFAULT_MAX_MESSAGE_BYTES) {
    throw new TypeError(`LSP maximum message size must be between 1 and ${DEFAULT_MAX_MESSAGE_BYTES} bytes.`);
  }

  let input = Buffer.alloc(0);
  let disposed = false;

  function fail(error) {
    if (disposed) return;
    disposed = true;
    input = Buffer.alloc(0);
    onError(error instanceof Error ? error : new Error(String(error)));
  }

  function send(message) {
    if (disposed) throw new Error("The LSP transport is closed.");
    if (message === null || typeof message !== "object" || Array.isArray(message)) {
      throw new TypeError("An LSP message must be a JSON object.");
    }

    const body = Buffer.from(JSON.stringify(message), "utf8");
    if (body.length > maxMessageBytes) {
      throw new RangeError(`LSP message exceeds the ${maxMessageBytes}-byte limit.`);
    }
    const header = Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "ascii");
    write(Buffer.concat([header, body]));
  }

  function accept(chunk) {
    if (disposed) return;
    if (!Buffer.isBuffer(chunk) && !(chunk instanceof Uint8Array) && typeof chunk !== "string") {
      throw new TypeError("LSP input must be a Buffer, Uint8Array, or string.");
    }

    input = Buffer.concat([input, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);
    while (!disposed) {
      const separator = input.indexOf("\r\n\r\n");
      if (separator < 0) {
        if (input.length > MAX_HEADER_BYTES) fail(new Error("LSP message header exceeds the size limit."));
        return;
      }
      if (separator > MAX_HEADER_BYTES) {
        fail(new Error("LSP message header exceeds the size limit."));
        return;
      }

      const headerText = input.subarray(0, separator).toString("ascii");
      const lengths = headerText.split("\r\n")
        .filter((line) => /^content-length\s*:/i.test(line))
        .map((line) => line.slice(line.indexOf(":") + 1).trim());
      if (lengths.length !== 1 || !/^\d+$/.test(lengths[0])) {
        fail(new Error("LSP message must contain exactly one valid Content-Length header."));
        return;
      }
      const length = Number(lengths[0]);
      if (!Number.isSafeInteger(length) || length < 1 || length > maxMessageBytes) {
        fail(new Error(`LSP Content-Length must be between 1 and ${maxMessageBytes} bytes.`));
        return;
      }

      const bodyStart = separator + 4;
      if (input.length - bodyStart < length) return;
      const body = input.subarray(bodyStart, bodyStart + length);
      input = input.subarray(bodyStart + length);

      let message;
      try {
        message = JSON.parse(body.toString("utf8"));
      } catch (error) {
        fail(new Error(`Invalid JSON in LSP message: ${error.message}`));
        return;
      }
      if (message === null || typeof message !== "object" || Array.isArray(message)) {
        fail(new Error("LSP message body must be a JSON object."));
        return;
      }
      try {
        onMessage(message);
      } catch (error) {
        fail(error);
      }
    }
  }

  function dispose() {
    disposed = true;
    input = Buffer.alloc(0);
  }

  return { accept, send, dispose, get disposed() { return disposed; } };
}

module.exports = { createLspTransport };
