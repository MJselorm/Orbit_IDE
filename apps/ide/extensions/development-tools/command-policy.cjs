function classifyCommand(command) {
  const normalized = command.trim().toLowerCase();
  const classifications = [];
  if (/^(?:npm|pnpm|yarn)\s+(?:install|add|remove|uninstall|update)\b|^(?:pip|pip3)\s+install\b|^(?:dotnet)\s+add\b|^(?:go)\s+get\b/.test(normalized)) {
    classifications.push("dependency-install");
  }
  if (/\b(?:test|pytest|jest|vitest|playwright)\b/.test(normalized) ||
      /^(?:npm|pnpm|yarn)\s+(?:run\s+)?test\b/.test(normalized)) {
    classifications.push("test");
  }
  if (/\b(?:build|compile|bundle|package)\b/.test(normalized) ||
      /^(?:npm|pnpm|yarn)\s+(?:run\s+)?build\b/.test(normalized)) {
    classifications.push("build");
  }
  if (/^(?:curl|wget)\b|^(?:npm|pnpm|yarn)\s+(?:publish|pack)\b|^(?:git)\s+(?:pull|push|fetch|clone)\b|https?:\/\//.test(normalized)) {
    classifications.push("network");
  }
  return classifications;
}

function validateCommandDisclosure(command) {
  if (typeof command !== "string" || !command.trim()) {
    throw new Error("The proposed command is empty.");
  }
  if (command.includes("\0")) {
    throw new Error("The proposed command contains a null byte.");
  }
  if (/[\r\n]/.test(command)) {
    throw new Error("The proposed command must be one exact line.");
  }
  if (/[|&;><`]/.test(command) || /\$\(/.test(command)) {
    throw new Error("Compound, piped, redirected, or shell-expanded commands are not allowed.");
  }
  return true;
}

module.exports = { classifyCommand, validateCommandDisclosure };
