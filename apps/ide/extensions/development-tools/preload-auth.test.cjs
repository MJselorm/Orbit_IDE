const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadPreload() {
  const calls = [];
  let bridge;
  const ipcRenderer = {
    invoke: (...args) => {
      calls.push(args);
      return Promise.resolve(args[0]);
    }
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
      if (name === "@better-auth/electron/preload") return { setupRenderer() {} };
      throw new Error(`Unexpected preload dependency: ${name}`);
    }
  });

  return { bridge, calls };
}

test("preload exposes auth bridge methods backed by the matching IPC handlers", async () => {
  const { bridge, calls } = loadPreload();
  const credentials = { email: "student@example.test", password: "password" };

  assert.equal(await bridge.isAuthConfigured(), "orbit:auth-configured");
  assert.equal(await bridge.getAuthSession(), "orbit:auth-session");
  assert.equal(await bridge.authenticateEmail("sign-in", credentials), "orbit:auth-email");
  assert.equal(await bridge.resendEmailVerificationCode(credentials.email), "orbit:auth-email-code-resend");
  assert.equal(await bridge.verifyEmailCode(credentials.email, "123456"), "orbit:auth-email-code-verify");

  assert.deepEqual(calls, [
    ["orbit:auth-configured"],
    ["orbit:auth-session"],
    ["orbit:auth-email", "sign-in", credentials],
    ["orbit:auth-email-code-resend", credentials.email],
    ["orbit:auth-email-code-verify", credentials.email, "123456"]
  ]);
});
