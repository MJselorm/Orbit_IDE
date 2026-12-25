const fs = require("node:fs/promises");
const path = require("node:path");
const { readProjectConfig } = require("./workspace-config.cjs");

const LANGUAGE_SERVERS = {
  typescript: {
    packageName: "typescript-language-server",
    binaryName: "typescript-language-server",
    name: "TypeScript Language Server",
    args: ["--stdio"]
  },
  python: {
    packageName: "pyright",
    binaryName: "pyright-langserver",
    name: "Pyright Language Server",
    args: ["--stdio"]
  }
};

async function findPackageRoot(packageName, searchPaths, expectedName = packageName) {
  for (const searchPath of searchPaths) {
    let current = path.resolve(searchPath);
    while (true) {
      const packageRootCandidate = path.join(current, "node_modules", ...packageName.split("/"));
      try {
        const manifest = JSON.parse(await fs.readFile(path.join(packageRootCandidate, "package.json"), "utf8"));
        if (manifest.name === expectedName) return await fs.realpath(packageRootCandidate);
      } catch (error) {
        if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
      }

      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  return null;
}

async function findPackageBinary(packageName, binaryName, searchPaths) {
  const packageRoot = await findPackageRoot(packageName, searchPaths);
  if (!packageRoot) return null;
  const manifest = JSON.parse(await fs.readFile(path.join(packageRoot, "package.json"), "utf8"));
  const binary = typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.[binaryName];
  if (typeof binary !== "string" || !binary) return null;

  const binaryPath = await fs.realpath(path.resolve(packageRoot, binary));
  const relative = path.relative(packageRoot, binaryPath);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`The ${packageName} executable resolves outside its package.`);
  }
  if (!(await fs.stat(binaryPath)).isFile()) return null;
  return binaryPath;
}

async function resolveLanguageServer(root, language) {
  const definition = LANGUAGE_SERVERS[language];
  if (!definition) throw new Error(`No language-server configuration exists for ${String(language)}.`);

  const projectConfig = await readProjectConfig(root);
  const custom = projectConfig.languageServers?.[language];
  if (custom !== undefined) {
    if (!custom || typeof custom !== "object" || Array.isArray(custom)) {
      throw new Error(`The .orbit.json languageServers.${language} value must be an object.`);
    }
    const resolved = {
      name: typeof custom.name === "string" ? custom.name : definition.name,
      command: custom.command,
      args: custom.args
    };
    if (custom.initializationOptions !== undefined) resolved.initializationOptions = custom.initializationOptions;
    return resolved;
  }

  let initializationOptions = {};
  if (language === "typescript") {
    let typescriptRoot = await findPackageRoot("typescript", [root, __dirname]);
    if (!typescriptRoot || !(await fileExists(path.join(typescriptRoot, "lib", "tsserver.js")))) {
      typescriptRoot = await findPackageRoot("typescript-lsp-runtime", [root, __dirname], "typescript");
    }
    if (!typescriptRoot || !(await fileExists(path.join(typescriptRoot, "lib", "tsserver.js")))) {
      throw new Error("TypeScript is unavailable. Install TypeScript in the workspace or IDE dependencies.");
    }
    const tsserverPath = await fs.realpath(path.join(typescriptRoot, "lib", "tsserver.js"));
    initializationOptions = { tsserver: { path: tsserverPath } };
  }

  const binaryPath = await findPackageBinary(
    definition.packageName,
    definition.binaryName,
    [root, __dirname]
  );
  if (!binaryPath) {
    throw new Error(
      `${definition.name} is unavailable. Install the IDE dependencies or configure languageServers.${language} in .orbit.json.`
    );
  }
  return {
    name: definition.name,
    command: "node",
    args: [binaryPath, ...definition.args],
    initializationOptions
  };
}

async function fileExists(filePath) {
  try {
    return (await fs.stat(filePath)).isFile();
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

module.exports = { findPackageBinary, findPackageRoot, resolveLanguageServer };
