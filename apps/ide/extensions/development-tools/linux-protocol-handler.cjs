const fs = require("node:fs/promises");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);

function quoteDesktopArgument(value) {
  return `"${String(value).replace(/[\\"`$]/g, "\\$&")}"`;
}

function createDesktopEntry({ name, protocol, executable, args = [] }) {
  const command = [executable, ...args, "%u"].map((argument) =>
    argument === "%u" ? argument : quoteDesktopArgument(argument)
  ).join(" ");
  return [
    "[Desktop Entry]",
    "Type=Application",
    `Name=${name}`,
    `Exec=${command}`,
    "Terminal=false",
    "NoDisplay=true",
    `MimeType=x-scheme-handler/${protocol};`,
    "Categories=Development;IDE;",
    ""
  ].join("\n");
}

async function registerLinuxProtocolHandler({
  protocol,
  name,
  executable,
  args = [],
  homeDirectory,
  runCommand = (command, commandArgs) => execFileAsync(command, commandArgs)
}) {
  const desktopId = `${protocol}.desktop`;
  const applicationsDirectory = path.join(homeDirectory, ".local", "share", "applications");
  const desktopFile = path.join(applicationsDirectory, desktopId);
  await fs.mkdir(applicationsDirectory, { recursive: true });
  await fs.writeFile(desktopFile, createDesktopEntry({ name, protocol, executable, args }), { mode: 0o644 });
  await runCommand("xdg-mime", ["default", desktopId, `x-scheme-handler/${protocol}`]);
  return { desktopId, desktopFile };
}

module.exports = {
  createDesktopEntry,
  quoteDesktopArgument,
  registerLinuxProtocolHandler
};