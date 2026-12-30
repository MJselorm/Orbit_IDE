const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createSupabaseSessionStorage } = require("./supabase-session-storage.cjs");

test("session storage encrypts, restores, and removes only its own session", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-auth-storage-"));
  const filePath = path.join(directory, "session.bin");
  const safeStorage = {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => "gnome_libsecret",
    encryptString: (value) => Buffer.from(value).reverse(),
    decryptString: (value) => Buffer.from(value).reverse().toString("utf8")
  };
  try {
    const storage = createSupabaseSessionStorage({ safeStorage, filePath });
    await storage.setItem("orbit-session", "refresh-token-value");
    await storage.setItem("orbit-session-code-verifier", "pkce-verifier-value");
    const encryptedFile = await fs.readFile(filePath, "utf8");
    assert.equal(encryptedFile.includes("refresh-token-value"), false);
    assert.equal(encryptedFile.includes("pkce-verifier-value"), false);
    assert.equal(await storage.getItem("other-session"), null);
    assert.equal(await storage.getItem("orbit-session"), "refresh-token-value");
    assert.equal(await storage.getItem("orbit-session-code-verifier"), "pkce-verifier-value");
    await storage.removeItem("other-session");
    assert.equal(await storage.getItem("orbit-session"), "refresh-token-value");
    await storage.removeItem("orbit-session-code-verifier");
    assert.equal(await storage.getItem("orbit-session"), "refresh-token-value");
    await storage.removeItem("orbit-session");
    assert.equal(await storage.getItem("orbit-session"), null);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("session storage persists across processes without a secure keyring", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-auth-fallback-"));
  const filePath = path.join(directory, "session.bin");
  const safeStorage = {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => "basic_text",
    encryptString: () => { throw new Error("must not encrypt with basic_text"); }
  };
  try {
    const storage = createSupabaseSessionStorage({ safeStorage, filePath });
    assert.equal(storage.isPersistent(), true);
    assert.equal(await storage.getItem("orbit-session"), null);
    await storage.setItem("orbit-session", "refresh-token-value");
    await storage.setItem("orbit-session-code-verifier", "pkce-verifier-value");

    const callbackProcessStorage = createSupabaseSessionStorage({ safeStorage, filePath });
    assert.equal(await callbackProcessStorage.getItem("orbit-session"), "refresh-token-value");
    assert.equal(await callbackProcessStorage.getItem("orbit-session-code-verifier"), "pkce-verifier-value");

    await callbackProcessStorage.removeItem("orbit-session-code-verifier");
    await callbackProcessStorage.removeItem("orbit-session");
    assert.equal(await storage.getItem("orbit-session"), null);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});