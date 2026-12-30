const assert = require("node:assert/strict");
const test = require("node:test");
const { createAuthCallbackDelivery } = require("./auth-callback-delivery.cjs");

function makeWebContents() {
  const messages = [];
  return {
    messages,
    isDestroyed: () => false,
    send: (channel, result) => messages.push({ channel, result })
  };
}

test("delivers a callback received before renderer subscription exactly once", () => {
  const delivery = createAuthCallbackDelivery();
  const webContents = makeWebContents();
  const result = { success: true };

  delivery.publish(result);
  delivery.subscribe(webContents);
  delivery.unsubscribe(webContents);
  delivery.subscribe(webContents);

  assert.deepEqual(webContents.messages, [{ channel: "orbit:auth-google-callback", result }]);
});

test("publishes callbacks to active renderer subscribers", () => {
  const delivery = createAuthCallbackDelivery();
  const webContents = makeWebContents();
  const result = { success: false, error: "Sign-in failed." };

  delivery.subscribe(webContents);
  delivery.publish(result);

  assert.deepEqual(webContents.messages, [{ channel: "orbit:auth-google-callback", result }]);
});