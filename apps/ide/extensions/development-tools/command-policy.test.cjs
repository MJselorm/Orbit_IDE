const assert = require("node:assert/strict");
const test = require("node:test");
const { classifyCommand, validateCommandDisclosure } = require("./command-policy.cjs");

test("classifies sensitive command categories", () => {
  assert.deepEqual(classifyCommand("npm install"), ["dependency-install"]);
  assert.deepEqual(classifyCommand("npm test"), ["test"]);
  assert.deepEqual(classifyCommand("pnpm run build"), ["build"]);
  assert.deepEqual(classifyCommand("git pull"), ["network"]);
  assert.deepEqual(classifyCommand("curl https://example.com"), ["network"]);
  assert.deepEqual(classifyCommand("node index.js"), []);
});

test("rejects undisclosed compound and shell-expanded commands", () => {
  assert.throws(() => validateCommandDisclosure("npm test && node index.js"), /Compound/);
  assert.throws(() => validateCommandDisclosure("echo $(whoami)"), /Compound/);
  assert.throws(() => validateCommandDisclosure("echo secret > out.txt"), /Compound/);
  assert.throws(() => validateCommandDisclosure("npm test\nnode index.js"), /one exact line/);
  assert.equal(validateCommandDisclosure("npm test"), true);
});
