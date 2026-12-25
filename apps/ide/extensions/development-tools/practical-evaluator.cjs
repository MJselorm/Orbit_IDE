const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const DEFAULT_TIMEOUT_MS = 3000;
const MAX_OUTPUT_BYTES = 256 * 1024;
const EXCLUDED_COPY_ENTRIES = new Set(['.git', 'node_modules', '.venv', '__pycache__', '.pytest_cache']);

const normalizeOutput = (value) => String(value ?? '').replaceAll('\r\n', '\n').replace(/\s+$/u, '');

function buildIsolatedEnv(tempDir) {
  const env = {
    TEMP: tempDir,
    TMP: tempDir,
    HOME: tempDir,
    PYTHONNOUSERSITE: '1',
    PYTHONDONTWRITEBYTECODE: '1',
    PYTHONIOENCODING: 'utf-8'
  };
  if (process.env.PATH) env.PATH = process.env.PATH;
  if (process.platform === 'win32') {
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    if (process.env.WINDIR) env.WINDIR = process.env.WINDIR;
    if (process.env.ComSpec) env.ComSpec = process.env.ComSpec;
  }
  return env;
}

function killProcessTree(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    child.kill();
  } catch {
    // Process may already be exiting.
  }
  try {
    if (process.platform === 'win32' && child.pid) {
      const killer = spawn('taskkill', ['/T', '/F', '/PID', String(child.pid)], {
        windowsHide: true,
        stdio: 'ignore'
      });
      killer.on('error', () => {});
      killer.unref();
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    // Process already exited.
  }
}

function execute(command, args, cwd, input, timeoutMs, maxOutputBytes = MAX_OUTPUT_BYTES) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        windowsHide: true,
        env: buildIsolatedEnv(cwd),
        stdio: ['pipe', 'pipe', 'pipe']
      });
    } catch (error) {
      resolve({
        stdout: '',
        stderr: error instanceof Error ? error.message : String(error),
        exitCode: null,
        timedOut: false,
        outputTruncated: false,
        spawnError: true,
        durationMs: Date.now() - startedAt
      });
      return;
    }

    const stdoutChunks = [];
    const stderrChunks = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let timedOut = false;
    let outputTruncated = false;
    let spawnError = false;
    let settled = false;

    const finish = (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve({
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
        exitCode,
        timedOut,
        outputTruncated,
        spawnError,
        durationMs: Date.now() - startedAt
      });
    };

    const appendChunk = (chunks, chunk, currentBytes, isStdout) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      const remaining = maxOutputBytes - currentBytes;
      if (remaining > 0) {
        chunks.push(buf.length <= remaining ? buf : buf.subarray(0, remaining));
      }
      const nextBytes = currentBytes + buf.length;
      if (nextBytes > maxOutputBytes && !outputTruncated) {
        outputTruncated = true;
        if (isStdout) killProcessTree(child);
      }
      return Math.min(nextBytes, maxOutputBytes);
    };

    const timeout = setTimeout(() => {
      timedOut = true;
      killProcessTree(child);
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdoutBytes = appendChunk(stdoutChunks, chunk, stdoutBytes, true);
    });
    child.stderr.on('data', (chunk) => {
      stderrBytes = appendChunk(stderrChunks, chunk, stderrBytes, false);
    });
    child.stdin.on('error', () => {
      // Ignore EPIPE when the program exits without reading stdin.
    });
    child.once('error', (error) => {
      spawnError = true;
      stderrBytes = appendChunk(stderrChunks, Buffer.from(error.message), stderrBytes, false);
      finish(null);
    });
    child.once('close', (exitCode) => finish(exitCode));

    try {
      child.stdin.end(String(input ?? ''), 'utf8');
    } catch {
      // Stdin may already be closed.
    }
  });
}

function classifyResult(result, expectedOutput) {
  if (result.spawnError) return 'execution_error';
  if (result.timedOut) return 'timeout';
  if (result.outputTruncated) return 'output_limit';
  if (result.exitCode !== 0) {
    if (/(SyntaxError|IndentationError|TabError)\b/u.test(result.stderr)) {
      return 'syntax_error';
    }
    return 'runtime_error';
  }
  if (normalizeOutput(result.stdout) === normalizeOutput(expectedOutput)) {
    return 'passed';
  }
  return 'wrong_answer';
}

function normalizeWeight(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 1;
}

function computeWeightedScores(rawResults, maxScore) {
  const safeMax = Number.isFinite(Number(maxScore)) && Number(maxScore) >= 0 ? Number(maxScore) : 0;
  const totalWeight = rawResults.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0 || safeMax === 0) {
    return {
      score: 0,
      maxScore: safeMax,
      visibleScore: 0,
      visibleMaxScore: 0,
      hiddenScore: 0,
      hiddenMaxScore: 0,
      perTestMax: rawResults.map(() => 0),
      perTestAwarded: rawResults.map(() => 0)
    };
  }

  const perTestMaxRaw = rawResults.map((item) => (safeMax * item.weight) / totalWeight);
  const perTestAwarded = rawResults.map((item, idx) =>
    item.passed ? Math.round(perTestMaxRaw[idx] * 100) / 100 : 0
  );
  const perTestMax = perTestMaxRaw.map((val) => Math.round(val * 100) / 100);

  const passedWeight = rawResults.reduce((sum, item) => sum + (item.passed ? item.weight : 0), 0);
  const score = Math.min(safeMax, Math.round((safeMax * passedWeight) / totalWeight));

  const visibleWeight = rawResults.filter((item) => item.visible).reduce((sum, item) => sum + item.weight, 0);
  const visiblePassedWeight = rawResults.filter((item) => item.visible && item.passed).reduce((sum, item) => sum + item.weight, 0);
  const hiddenWeight = rawResults.filter((item) => !item.visible).reduce((sum, item) => sum + item.weight, 0);
  const hiddenPassedWeight = rawResults.filter((item) => !item.visible && item.passed).reduce((sum, item) => sum + item.weight, 0);

  const visibleMaxScore = Math.round((safeMax * visibleWeight) / totalWeight);
  const hiddenMaxScore = Math.max(0, safeMax - visibleMaxScore);
  const visibleScore = visibleWeight > 0 ? Math.min(visibleMaxScore, Math.round((safeMax * visiblePassedWeight) / totalWeight)) : 0;
  const hiddenScore = hiddenWeight > 0 ? Math.min(hiddenMaxScore, Math.round((safeMax * hiddenPassedWeight) / totalWeight)) : 0;

  return {
    score,
    maxScore: safeMax,
    visibleScore,
    visibleMaxScore,
    hiddenScore,
    hiddenMaxScore,
    perTestMax,
    perTestAwarded
  };
}

function summarizeEvaluation(results, maxScore = 0, hiddenTestCount = 0) {
  const weighted = computeWeightedScores(
    results.map((item) => ({
      visible: Boolean(item.visible),
      passed: Boolean(item.passed),
      weight: normalizeWeight(item.weight)
    })),
    maxScore
  );

  const enrichedResults = results.map((item, idx) => ({
    ...item,
    scoreAwarded: weighted.perTestAwarded[idx],
    maxScore: weighted.perTestMax[idx]
  }));

  const visibleResults = enrichedResults.filter((item) => item.visible);
  const hiddenResults = enrichedResults.filter((item) => !item.visible);
  const passed = enrichedResults.filter((item) => item.passed).length;
  const visiblePassed = visibleResults.filter((item) => item.passed).length;
  const hiddenPassed = hiddenResults.filter((item) => item.passed).length;
  const totalDurationMs = enrichedResults.reduce((sum, item) => sum + (item.durationMs || 0), 0);

  return {
    results: enrichedResults,
    passed,
    total: enrichedResults.length,
    visiblePassed,
    visibleTotal: visibleResults.length,
    hiddenPassed,
    hiddenTotal: hiddenResults.length,
    hiddenDeferredCount: hiddenResults.length === 0 ? Math.max(0, hiddenTestCount) : 0,
    score: weighted.score,
    maxScore: weighted.maxScore,
    visibleScore: weighted.visibleScore,
    visibleMaxScore: weighted.visibleMaxScore,
    hiddenScore: weighted.hiddenScore,
    hiddenMaxScore: weighted.hiddenMaxScore,
    totalDurationMs
  };
}

async function copyIsolatedSources(sourcePath, tempDir, copySiblings = true) {
  const resolvedSource = path.resolve(sourcePath);
  if (!copySiblings) {
    await fs.copyFile(resolvedSource, path.join(tempDir, path.basename(resolvedSource)));
    return path.join(tempDir, path.basename(resolvedSource));
  }

  const sourceDirectory = path.dirname(resolvedSource);
  await fs.cp(sourceDirectory, tempDir, {
    recursive: true,
    dereference: false,
    filter: (candidate) => {
      if (candidate === sourceDirectory) return true;
      const base = path.basename(candidate);
      if (EXCLUDED_COPY_ENTRIES.has(base)) return false;
      return true;
    }
  });
  return path.join(tempDir, path.basename(resolvedSource));
}

function buildPythonArgs(pythonCommand, entry) {
  const baseFlags = ['-s', '-B', '-X', 'utf8'];
  return pythonCommand === 'py' ? ['-3', ...baseFlags, entry] : [...baseFlags, entry];
}

async function evaluatePython({
  sourcePath,
  tests,
  pythonCommand,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxOutputBytes = MAX_OUTPUT_BYTES,
  copySiblings = true,
  mode = 'all',
  maxScore = 0
}) {
  const normalizedTests = Array.isArray(tests) ? tests : [];
  const visibleTests = normalizedTests.filter((item) => Boolean(item.visible));
  const hiddenTests = normalizedTests.filter((item) => !item.visible);
  const selectedTests = mode === 'visible' ? visibleTests : normalizedTests;

  if (!selectedTests.length) {
    return {
      ...summarizeEvaluation([], maxScore, hiddenTests.length),
      mode
    };
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-practical-'));
  try {
    const entry = await copyIsolatedSources(sourcePath, tempDir, copySiblings);
    const args = buildPythonArgs(pythonCommand, entry);
    const results = [];

    for (let index = 0; index < selectedTests.length; index += 1) {
      const test = selectedTests[index];
      const isVisible = Boolean(test.visible);
      const weight = normalizeWeight(test.weight);
      const result = await execute(
        pythonCommand,
        args,
        tempDir,
        test.input ?? '',
        timeoutMs,
        maxOutputBytes
      );
      const status = classifyResult(result, test.expectedOutput);
      const passed = status === 'passed';

      const baseRecord = {
        id: typeof test.id === 'string' && test.id ? test.id : `${isVisible ? 'visible' : 'hidden'}-${index + 1}`,
        name: isVisible
          ? (typeof test.name === 'string' && test.name ? test.name : `Test ${index + 1}`)
          : `Hidden test ${index + 1}`,
        visible: isVisible,
        status,
        passed,
        timedOut: result.timedOut,
        outputTruncated: result.outputTruncated,
        exitCode: result.exitCode,
        durationMs: result.durationMs,
        weight
      };

      if (isVisible) {
        results.push({
          ...baseRecord,
          input: String(test.input ?? ''),
          actualOutput: result.stdout,
          expectedOutput: String(test.expectedOutput ?? ''),
          error: result.stderr
        });
      } else {
        // Never leak hidden inputs, expected outputs, actual outputs, or tracebacks.
        results.push(baseRecord);
      }
    }

    return {
      ...summarizeEvaluation(results, maxScore, mode === 'visible' ? hiddenTests.length : 0),
      mode
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

module.exports = {
  DEFAULT_TIMEOUT_MS,
  MAX_OUTPUT_BYTES,
  buildIsolatedEnv,
  buildPythonArgs,
  classifyResult,
  computeWeightedScores,
  evaluatePython,
  normalizeOutput,
  summarizeEvaluation
};
