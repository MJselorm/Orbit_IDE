const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  createDesktopEntry,
  registerLinuxProtocolHandler
} = require("./linux-protocol-handler.cjs");

test("desktop entry quotes the development command and declares the URI handler", () => {
  const entry = createDesktopEntry({
    name: "Orbit IDE",
    protocol: "com.mjselorm.orbit",
    executable: "/opt/Electron App/electron",
    args: ["/home/user/Orbit IDE/main.js"]
  });
  assert.match(entry, /Exec="\/opt\/Electron App\/electron" "\/home\/user\/Orbit IDE\/main\.js" %u/);
  assert.match(entry, /MimeType=x-scheme-handler\/com\.mjselorm\.orbit;/);
});

test("registers the custom URI scheme with xdg-mime", async () => {
  const homeDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-protocol-"));
  const calls = [];
  try {
    const result = await registerLinuxProtocolHandler({
      protocol: "com.mjselorm.orbit",
      name: "Orbit IDE",
      executable: "/usr/bin/electron",
      args: ["/workspace/main.js"],
      homeDirectory,
      runCommand: async (...call) => calls.push(call)
    });
    const contents = await fs.readFile(result.desktopFile, "utf8");
    assert.match(contents, /MimeType=x-scheme-handler\/com\.mjselorm\.orbit;/);
    assert.deepEqual(calls, [[
      "xdg-mime",
      ["default", "com.mjselorm.orbit.desktop", "x-scheme-handler/com.mjselorm.orbit"]
    ]]);
  } finally {
    await fs.rm(homeDirectory, { recursive: true, force: true });
  }
});