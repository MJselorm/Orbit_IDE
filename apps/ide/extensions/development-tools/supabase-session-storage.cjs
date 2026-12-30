const fs = require("node:fs/promises");
const path = require("node:path");

function createSupabaseSessionStorage({ safeStorage, filePath }) {
  const fallbackFilePath = `${filePath}.fallback.json`;

  function secureStorageAvailable() {
    if (!safeStorage.isEncryptionAvailable()) return false;
    if (!safeStorage.getSelectedStorageBackend) return true;
    const backend = safeStorage.getSelectedStorageBackend();
    return backend !== "basic_text" && backend !== "unknown";
  }

  async function readFallbackValues() {
    try {
      const values = JSON.parse(await fs.readFile(fallbackFilePath, "utf8"));
      return values && typeof values === "object" && !Array.isArray(values) ? values : {};
    } catch (error) {
      if (error.code === "ENOENT") return null;
      return null;
    }
  }

  async function writeFallbackValues(values) {
    await fs.mkdir(path.dirname(fallbackFilePath), { recursive: true });
    const temporaryPath = `${fallbackFilePath}.${process.pid}.tmp`;
    await fs.writeFile(temporaryPath, JSON.stringify(values), { mode: 0o600 });
    await fs.rename(temporaryPath, fallbackFilePath);
  }

  async function readValues() {
    if (!secureStorageAvailable()) return await readFallbackValues();
    try {
      const encrypted = await fs.readFile(filePath);
      const record = JSON.parse(safeStorage.decryptString(encrypted));
      if (record?.version !== 1) return {};
      if (record.values && typeof record.values === "object" && !Array.isArray(record.values)) {
        return record.values;
      }
      if (typeof record.key === "string" && typeof record.value === "string") {
        return { [record.key]: record.value };
      }
      return {};
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  }

  async function writeValues(values) {
    if (!secureStorageAvailable()) {
      await writeFallbackValues(values);
      return;
    }
    const encrypted = safeStorage.encryptString(JSON.stringify({ version: 1, values }));
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const temporaryPath = `${filePath}.${process.pid}.tmp`;
    await fs.writeFile(temporaryPath, encrypted, { mode: 0o600 });
    await fs.rename(temporaryPath, filePath);
  }

  return {
    async getItem(key) {
      if (!secureStorageAvailable()) {
        const fallback = await readFallbackValues();
        return typeof fallback?.[key] === "string" ? fallback[key] : null;
      }
      const values = await readValues();
      return typeof values?.[key] === "string" ? values[key] : null;
    },
    async setItem(key, value) {
      if (!secureStorageAvailable()) {
        const values = await readFallbackValues() ?? {};
        values[key] = value;
        await writeFallbackValues(values);
        return;
      }
      const values = await readValues() ?? {};
      values[key] = value;
      await writeValues(values);
    },
    async removeItem(key) {
      if (!secureStorageAvailable()) {
        const values = await readFallbackValues();
        if (!values || !(key in values)) return;
        delete values[key];
        if (Object.keys(values).length === 0) {
          await fs.rm(fallbackFilePath, { force: true });
        } else {
          await writeFallbackValues(values);
        }
        return;
      }
      const values = await readValues();
      if (!values || !(key in values)) return;
      delete values[key];
      if (Object.keys(values).length === 0) {
        await fs.rm(filePath, { force: true });
      } else {
        await writeValues(values);
      }
    },
    // A mode-0600 fallback file is used when Electron's keyring is unavailable.
    isPersistent: () => true
  };
}

module.exports = { createSupabaseSessionStorage };