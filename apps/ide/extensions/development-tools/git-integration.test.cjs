const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");
const { after, before, test } = require("node:test");
const { createGitIntegration } = require("./git-integration.cjs");

const execFileAsync = promisify(execFile);
let repository;
let remoteRepository;
let git;

async function runGit(args) {
  await execFileAsync("git", args, { cwd: repository, windowsHide: true });
}

before(async () => {
  repository = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-git-test-"));
  await runGit(["init", "-b", "main"]);
  await runGit(["config", "user.name", "Orbit Test"]);
  await runGit(["config", "user.email", "orbit-test@example.invalid"]);
  git = createGitIntegration(() => repository);
});

after(async () => {
  await fs.rm(repository, { recursive: true, force: true });
  if (remoteRepository) await fs.rm(remoteRepository, { recursive: true, force: true });
});

test("reports the branch, stages and unstages files, and displays diffs", async () => {
  await fs.writeFile(path.join(repository, "tracked.txt"), "first\n");
  await git.stage(["tracked.txt"]);
  let status = await git.getStatus();
  assert.equal(status.branch, "main");
  assert.equal(status.changes[0].path, "tracked.txt");
  assert.equal(status.changes[0].staged, true);

  const stagedDiff = await git.getDiff("tracked.txt", true);
  assert.match(stagedDiff, /\+first/);
  await git.unstage(["tracked.txt"]);
  status = await git.getStatus();
  assert.equal(status.changes[0].staged, false);

  const untrackedDiff = await git.getDiff("tracked.txt");
  assert.match(untrackedDiff, /\+first/);

  await git.stage(["tracked.txt"]);
  await git.unstage(null);
  status = await git.getStatus();
  assert.equal(status.changes[0].staged, false);
});

test("commits, lists history, and creates and switches branches", async () => {
  await git.stage(null);
  await git.commit("Add tracked file");
  const history = await git.getHistory();
  assert.equal(history[0].subject, "Add tracked file");
  assert.equal(history[0].author, "Orbit Test");

  await git.createBranch("feature/test");
  assert.equal((await git.getStatus()).branch, "feature/test");
  assert.deepEqual(await git.getBranches(), ["feature/test", "main"]);
  await git.switchBranch("main");
  assert.equal((await git.getStatus()).branch, "main");
});

test("rejects invalid paths and empty commit messages", async () => {
  await assert.rejects(git.stage(["../outside.txt"]), /stay inside the repository/);
  await assert.rejects(git.getDiff(path.join(repository, "tracked.txt")), /stay inside the repository/);
  await assert.rejects(git.commit("  "), /commit message/);
  await assert.rejects(git.createBranch("../invalid"), /branch/);
});

test("first push publishes the current branch and configures its upstream", async () => {
  remoteRepository = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-git-remote-"));
  await execFileAsync("git", ["init", "--bare", remoteRepository], { windowsHide: true });
  await runGit(["remote", "add", "origin", remoteRepository]);
  await fs.writeFile(path.join(repository, "push.txt"), "push test\n");
  await git.stage(null);
  await git.commit("Prepare first push");

  await git.push();

  const status = await git.getStatus();
  assert.equal(status.branch, "main");
  assert.equal(status.ahead, 0);
  const remoteBranch = await execFileAsync(
    "git",
    ["--git-dir", remoteRepository, "branch", "--list", "main"],
    { windowsHide: true }
  );
  assert.equal(remoteBranch.stdout.trim(), "main");
});
