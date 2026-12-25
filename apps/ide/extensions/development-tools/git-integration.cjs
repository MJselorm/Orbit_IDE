const { execFile } = require("node:child_process");
const path = require("node:path");

const MAX_GIT_OUTPUT_BYTES = 8 * 1024 * 1024;

function createGitIntegration(getWorkspaceRoot) {
  function run(commandArgs, cwd, acceptedExitCodes = []) {
    return new Promise((resolve, reject) => {
      execFile(
        "git",
        commandArgs,
        { cwd, encoding: "utf8", windowsHide: true, maxBuffer: MAX_GIT_OUTPUT_BYTES },
        (error, stdout, stderr) => {
          if (error && !acceptedExitCodes.includes(error.code)) {
            reject(new Error(stderr.trim() || error.message));
            return;
          }
          resolve(stdout);
        }
      );
    });
  }

  async function getRepositoryRoot() {
    const workspaceRoot = getWorkspaceRoot();
    if (!workspaceRoot) throw new Error("Open a workspace folder first.");
    try {
      return (await run(["rev-parse", "--show-toplevel"], workspaceRoot)).trim();
    } catch (error) {
      throw new Error(`The selected workspace is not a Git repository: ${error.message}`);
    }
  }

  async function runInRepository(args, acceptedExitCodes = []) {
    const root = await getRepositoryRoot();
    return { root, output: await run(args, root, acceptedExitCodes) };
  }

  function validatePaths(paths) {
    if (!Array.isArray(paths) || paths.length === 0) {
      throw new Error("Select at least one file.");
    }
    return paths.map((relativePath) => {
      if (
        typeof relativePath !== "string" ||
        !relativePath ||
        relativePath.includes("\0") ||
        path.isAbsolute(relativePath) ||
        relativePath.replaceAll("\\", "/").split("/").includes("..")
      ) {
        throw new Error("Git file paths must stay inside the repository.");
      }
      return relativePath;
    });
  }

  async function getStatus() {
    const { root, output } = await runInRepository([
      "status", "--porcelain=v1", "-z", "--branch", "--untracked-files=all"
    ]);
    const records = output.split("\0");
    const branchRecord = records.shift() ?? "";
    const branchDescription = branchRecord.replace(/^## /, "");
    const upstreamState = branchDescription.match(/\[(.*?)\]/)?.[1] ?? "";
    const branch = (await run(["branch", "--show-current"], root)).trim();
    let head = "";
    if (!branch) {
      head = (await run(["rev-parse", "--short", "HEAD"], root)).trim();
    }

    const changes = [];
    for (let index = 0; index < records.length; index += 1) {
      const record = records[index];
      if (record.length < 4) continue;
      const status = record.slice(0, 2);
      const relativePath = record.slice(3);
      const renamed = status.includes("R") || status.includes("C");
      changes.push({
        path: relativePath,
        status,
        staged: status[0] !== " " && status[0] !== "?",
        unstaged: status[1] !== " " && status[1] !== "?",
        untracked: status === "??"
      });
      if (renamed) index += 1;
    }

    const ahead = Number(upstreamState.match(/ahead (\d+)/)?.[1] ?? 0);
    const behind = Number(upstreamState.match(/behind (\d+)/)?.[1] ?? 0);
    return { root, branch, head, detached: !branch, ahead, behind, changes };
  }

  async function getDiff(relativePath, staged = false) {
    const safePath = validatePaths([relativePath])[0];
    const { output } = staged
      ? await runInRepository(["diff", "--cached", "--no-ext-diff", "--no-color", "--", safePath])
      : await runInRepository(["diff", "--no-ext-diff", "--no-color", "--", safePath]);
    if (output || staged) return output;

    const status = await getStatus();
    if (status.changes.some((change) => change.path === safePath && change.untracked)) {
      const { output: untrackedDiff } = await runInRepository(
        ["diff", "--no-index", "--no-ext-diff", "--no-color", "--", "/dev/null", safePath],
        [1]
      );
      return untrackedDiff;
    }
    return output;
  }

  async function stage(paths) {
    if (paths === null) {
      await runInRepository(["add", "--all"]);
      return;
    }
    await runInRepository(["add", "--", ...validatePaths(paths)]);
  }

  async function unstage(paths) {
    const root = await getRepositoryRoot();
    const selectedPaths = paths === null
      ? (await getStatus()).changes.filter((change) => change.staged).map((change) => change.path)
      : validatePaths(paths);
    if (selectedPaths.length === 0) return;
    await run(["reset", "-q", "--", ...selectedPaths], root);
  }

  async function commit(message) {
    if (typeof message !== "string" || !message.trim()) {
      throw new Error("Enter a commit message.");
    }
    await runInRepository(["commit", "-m", message.trim()]);
  }

  async function validateBranchName(name) {
    if (typeof name !== "string" || !name.trim()) {
      throw new Error("Enter a branch name.");
    }
    await runInRepository(["check-ref-format", "--branch", name.trim()]);
    return name.trim();
  }

  async function createBranch(name) {
    const branchName = await validateBranchName(name);
    await runInRepository(["switch", "-c", branchName]);
  }

  async function switchBranch(name) {
    const branchName = await validateBranchName(name);
    await runInRepository(["switch", branchName]);
  }

  async function getBranches() {
    const { output } = await runInRepository(["branch", "--format=%(refname:short)"]);
    return output.split(/\r?\n/).filter(Boolean);
  }

  async function pull() {
    await runInRepository(["pull", "--ff-only"]);
  }

  async function push() {
    const root = await getRepositoryRoot();
    const branch = (await run(["branch", "--show-current"], root)).trim();
    if (!branch) throw new Error("Switch to a branch before pushing.");
    const upstream = (await run([
      "for-each-ref", "--format=%(upstream:short)", `refs/heads/${branch}`
    ], root)).trim();
    if (upstream) {
      await run(["push"], root);
      return;
    }

    const remotes = (await run(["remote"], root)).split(/\r?\n/).filter(Boolean);
    if (!remotes.length) throw new Error("Add a Git remote before pushing.");
    const remote = remotes.includes("origin")
      ? "origin"
      : remotes.length === 1
        ? remotes[0]
        : null;
    if (!remote) throw new Error("Set an upstream for this branch; multiple remotes are configured.");
    await run(["push", "--set-upstream", remote, branch], root);
  }

  async function getHistory() {
    const { output } = await runInRepository([
      "log", "-n", "50", "--format=%H%x1f%h%x1f%s%x1f%an%x1f%aI"
    ]);
    return output.split(/\r?\n/).filter(Boolean).map((line) => {
      const [hash, shortHash, subject, author, date] = line.split("\x1f");
      return { hash, shortHash, subject, author, date };
    });
  }

  return {
    getStatus,
    getDiff,
    stage,
    unstage,
    commit,
    createBranch,
    switchBranch,
    getBranches,
    pull,
    push,
    getHistory
  };
}

module.exports = { createGitIntegration };
