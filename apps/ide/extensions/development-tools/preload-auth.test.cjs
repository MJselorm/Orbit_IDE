const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadPreload() {
  const calls = [];
  const listeners = new Map();
  let bridge;
  const ipcRenderer = {
    invoke: (...args) => {
      calls.push(args);
      return Promise.resolve(args[0]);
    },
    on: (channel, callback) => listeners.set(channel, callback),
    removeListener: (channel) => listeners.delete(channel)
  };

  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "preload.cjs"), "utf8"), {
    process: { platform: "win32", versions: { electron: "", chrome: "", node: "" } },
    require: (name) => {
      if (name === "electron") {
        return {
          contextBridge: {
            exposeInMainWorld: (key, value) => {
              if (key === "orbitBridge") bridge = value;
            }
          },
          ipcRenderer
        };
      }
      throw new Error(`Unexpected preload dependency: ${name}`);
    }
  });

  return { bridge, calls, listeners };
}

test("preload exposes Google auth and callback status through the narrow bridge", async () => {
  const { bridge, calls, listeners } = loadPreload();

  assert.equal(await bridge.isAuthConfigured(), "orbit:auth-configured");
  assert.equal(await bridge.getAuthSession(), "orbit:auth-session");
  assert.equal(await bridge.signInWithGoogle(), "orbit:auth-google-start");
  assert.equal(await bridge.signOut(), "orbit:auth-sign-out");
  const callbacks = [];
  const unsubscribe = bridge.onGoogleAuthCallback((result) => callbacks.push(result));
  listeners.get("orbit:auth-google-callback")(null, { success: true });
  unsubscribe();
  assert.deepEqual(callbacks, [{ success: true }]);
  assert.equal("authenticateEmail" in bridge, false);

  assert.deepEqual(calls, [
    ["orbit:auth-configured"],
    ["orbit:auth-session"],
    ["orbit:auth-google-start"],
    ["orbit:auth-sign-out"],
    ["orbit:auth-google-callback-subscribe"],
    ["orbit:auth-google-callback-unsubscribe"]
  ]);
  assert.equal(listeners.has("orbit:auth-google-callback"), false);
});
