const fs = require("node:fs/promises");
const path = require("node:path");

const ALLOWED_PERMISSIONS = new Set([
  "workspace.read",
  "workspace.write",
  "terminal.run",
  "git.read",
  "git.write"
]);

function validateManifest(manifest) {
  if (!manifest || typeof manifest !== "object") throw new Error("Invalid extension manifest.");
  if (typeof manifest.id !== "string" || !/^[a-z0-9][a-z0-9.-]{1,63}$/i.test(manifest.id)) {
    throw new Error("The extension manifest has an invalid ID.");
  }
  if (typeof manifest.name !== "string" || !manifest.name.trim()) {
    throw new Error("The extension manifest requires a name.");
  }
  if (typeof manifest.version !== "string" || !manifest.version.trim()) {
    throw new Error("The extension manifest requires a version.");
  }
  if (manifest.permissions !== undefined && !Array.isArray(manifest.permissions)) {
    throw new Error("Extension permissions must be an array.");
  }
  const permissions = manifest.permissions || [];
  const invalid = permissions.filter((permission) =>
    typeof permission !== "string" || !ALLOWED_PERMISSIONS.has(permission)
  );
  if (invalid.length) {
    throw new Error(`Extension requests unsupported permissions: ${invalid.join(", ")}`);
  }
  return {
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    permissions: [...new Set(permissions)]
  };
}

async function discoverExtensions(extensionRoot) {
  if (typeof extensionRoot !== "string" || !extensionRoot) {
    throw new Error("An extension root is required.");
  }
  await fs.mkdir(extensionRoot, { recursive: true });
  const entries = await fs.readdir(extensionRoot, { withFileTypes: true });
  const discovered = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const manifestPath = path.join(extensionRoot, entry.name, "extension.json");
    try {
      const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
      discovered.push(validateManifest(manifest));
    } catch (error) {
      if (error.code !== "ENOENT") continue;
    }
  }
  return discovered.sort((left, right) => left.id.localeCompare(right.id));
}

async function installExtension(extensionRoot, sourceDirectory, approve) {
  if (typeof approve !== "function" || await approve() !== true) {
    throw new Error("Extension installation requires explicit approval.");
  }
  const sourceRoot = path.resolve(sourceDirectory);
  const manifest = validateManifest(JSON.parse(await fs.readFile(path.join(sourceRoot, "extension.json"), "utf8")));
  const destination = path.resolve(extensionRoot, manifest.id);
  const root = path.resolve(extensionRoot);
  if (path.dirname(destination) !== root) throw new Error("The extension destination is outside the extension root.");
  await fs.mkdir(root, { recursive: true });
  try {
    await fs.lstat(destination);
    throw new Error(`Extension "${manifest.id}" is already installed.`);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await fs.cp(sourceRoot, destination, { recursive: true });
  return validateManifest(JSON.parse(await fs.readFile(path.join(destination, "extension.json"), "utf8")));
}

async function removeExtension(extensionRoot, extensionId, approve) {
  if (!/^[a-z0-9][a-z0-9.-]{1,63}$/i.test(extensionId)) {
    throw new Error("A valid extension ID is required.");
  }
  if (typeof approve !== "function" || await approve(extensionId) !== true) {
    throw new Error("Extension removal requires explicit approval.");
  }
  const root = path.resolve(extensionRoot);
  const destination = path.resolve(root, extensionId);
  if (path.dirname(destination) !== root) throw new Error("The extension destination is outside the extension root.");
  await fs.rm(destination, { recursive: true, force: true });
  return { id: extensionId };
}

module.exports = { ALLOWED_PERMISSIONS, validateManifest, discoverExtensions, installExtension, removeExtension };
