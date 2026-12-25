const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const {
  classifyResult,
  computeWeightedScores,
  evaluatePython,
  normalizeOutput
} = require('./practical-evaluator.cjs');

function detectPython() {
  const probe = spawnSync('python', ['--version'], { windowsHide: true });
  return probe.status === 0 ? 'python' : null;
}

const pythonCommand = detectPython();

test('normalizeOutput strips CRLF and trailing whitespace', () => {
  assert.equal(normalizeOutput('42\r\n  \n'), '42');
  assert.equal(normalizeOutput('a\r\nb\r\n'), 'a\nb');
});

test('computeWeightedScores calculates proportional visible and hidden marks', () => {
  const scores = computeWeightedScores(
    [
      { visible: true, passed: true, weight: 1 },
      { visible: false, passed: false, weight: 1 },
      { visible: false, passed: true, weight: 2 }
    ],
    20
  );
  assert.equal(scores.maxScore, 20);
  assert.equal(scores.score, 15);
  assert.equal(scores.visibleScore, 5);
  assert.equal(scores.visibleMaxScore, 5);
  assert.equal(scores.hiddenScore, 10);
  assert.equal(scores.hiddenMaxScore, 15);
});

test('classifyResult distinguishes syntax, runtime, timeout, output limit, and wrong answer', () => {
  assert.equal(classifyResult({ stdout: '1\n', stderr: '', exitCode: 0, timedOut: false, outputTruncated: false, spawnError: false }, '1'), 'passed');
  assert.equal(classifyResult({ stdout: '2\n', stderr: '', exitCode: 0, timedOut: false, outputTruncated: false, spawnError: false }, '1'), 'wrong_answer');
  assert.equal(classifyResult({ stdout: '', stderr: 'SyntaxError: invalid syntax', exitCode: 1, timedOut: false, outputTruncated: false, spawnError: false }, '1'), 'syntax_error');
  assert.equal(classifyResult({ stdout: '', stderr: 'ZeroDivisionError: division by zero', exitCode: 1, timedOut: false, outputTruncated: false, spawnError: false }, '1'), 'runtime_error');
  assert.equal(classifyResult({ stdout: '', stderr: '', exitCode: null, timedOut: true, outputTruncated: false, spawnError: false }, '1'), 'timeout');
  assert.equal(classifyResult({ stdout: 'x', stderr: '', exitCode: null, timedOut: false, outputTruncated: true, spawnError: false }, '1'), 'output_limit');
  assert.equal(classifyResult({ stdout: '', stderr: 'ENOENT', exitCode: null, timedOut: false, outputTruncated: false, spawnError: true }, '1'), 'execution_error');
});

test('evaluatePython runs visible-only mode and defers hidden tests', { skip: !pythonCommand }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-eval-'));
  try {
    const sourcePath = path.join(dir, 'main.py');
    await fs.writeFile(sourcePath, 'a, b = map(int, input().split())\nprint(a + b)\n', 'utf8');
    const evalResult = await evaluatePython({
      sourcePath,
      pythonCommand,
      mode: 'visible',
      maxScore: 10,
      tests: [
        { id: 'v-1', name: 'Sample', visible: true, input: '3 4', expectedOutput: '7', weight: 1 },
        { id: 'h-1', name: 'Secret', visible: false, input: '10 20', expectedOutput: '30', weight: 1 }
      ]
    });
    assert.equal(evalResult.mode, 'visible');
    assert.equal(evalResult.results.length, 1);
    assert.equal(evalResult.visiblePassed, 1);
    assert.equal(evalResult.visibleTotal, 1);
    assert.equal(evalResult.hiddenTotal, 0);
    assert.equal(evalResult.hiddenDeferredCount, 1);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('evaluatePython executes hidden tests without leaking input, expected, actual, or stderr', { skip: !pythonCommand }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-eval-'));
  try {
    const sourcePath = path.join(dir, 'main.py');
    await fs.writeFile(sourcePath, 'import sys\nval = input()\nprint("WRONG_" + val)\nprint("SECRET_TRACE", file=sys.stderr)\n', 'utf8');
    const evalResult = await evaluatePython({
      sourcePath,
      pythonCommand,
      mode: 'all',
      maxScore: 10,
      tests: [
        { id: 'v-1', name: 'Sample', visible: true, input: 'abc', expectedOutput: 'abc', weight: 1 },
        { id: 'h-1', name: 'TopSecretCase', visible: false, input: 'SUPER_SECRET_INPUT', expectedOutput: 'SUPER_SECRET_EXPECTED', weight: 1 }
      ]
    });
    const visible = evalResult.results[0];
    const hidden = evalResult.results[1];
    assert.equal(visible.visible, true);
    assert.equal(visible.passed, false);
    assert.equal(visible.status, 'wrong_answer');
    assert.equal(visible.expectedOutput, 'abc');
    assert.match(visible.actualOutput, /WRONG_abc/u);

    assert.equal(hidden.visible, false);
    assert.equal(hidden.passed, false);
    assert.equal(hidden.status, 'wrong_answer');
    assert.equal(hidden.input, undefined);
    assert.equal(hidden.expectedOutput, undefined);
    assert.equal(hidden.actualOutput, undefined);
    assert.equal(hidden.error, undefined);
    assert.doesNotMatch(JSON.stringify(hidden), /SUPER_SECRET|SECRET_TRACE|TopSecretCase/u);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('evaluatePython scrubs environment secrets and handles helper modules without copying node_modules', { skip: !pythonCommand }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-eval-'));
  const previousSecret = process.env.ORBIT_TEST_SECRET_TOKEN;
  process.env.ORBIT_TEST_SECRET_TOKEN = 'must-not-leak';
  try {
    await fs.mkdir(path.join(dir, 'node_modules'), { recursive: true });
    await fs.writeFile(path.join(dir, 'node_modules', 'sentinel.txt'), 'ignore-me', 'utf8');
    await fs.writeFile(path.join(dir, 'helper.py'), 'def greet(x): return "hi " + x\n', 'utf8');
    const sourcePath = path.join(dir, 'main.py');
    await fs.writeFile(
      sourcePath,
      'import os\nfrom helper import greet\nassert "ORBIT_TEST_SECRET_TOKEN" not in os.environ\nassert not os.path.exists("node_modules")\nprint(greet(input().strip()))\n',
      'utf8'
    );
    const evalResult = await evaluatePython({
      sourcePath,
      pythonCommand,
      mode: 'all',
      maxScore: 10,
      copySiblings: true,
      tests: [{ id: 'v-1', name: 'Isolation', visible: true, input: 'orbit', expectedOutput: 'hi orbit', weight: 1 }]
    });
    assert.equal(evalResult.passed, 1);
    assert.equal(evalResult.score, 10);
  } finally {
    if (previousSecret === undefined) delete process.env.ORBIT_TEST_SECRET_TOKEN;
    else process.env.ORBIT_TEST_SECRET_TOKEN = previousSecret;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('evaluatePython enforces timeouts, output limits, and EPIPE safety', { skip: !pythonCommand }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-eval-'));
  try {
    const timeoutFile = path.join(dir, 'timeout.py');
    await fs.writeFile(timeoutFile, 'import time\ntime.sleep(5)\n', 'utf8');
    const timeoutResult = await evaluatePython({
      sourcePath: timeoutFile,
      pythonCommand,
      timeoutMs: 250,
      copySiblings: false,
      mode: 'all',
      tests: [{ name: 'Loop', visible: true, input: 'ignored\n'.repeat(1000), expectedOutput: 'ok' }]
    });
    assert.equal(timeoutResult.results[0].timedOut, true);
    assert.equal(timeoutResult.results[0].status, 'timeout');

    const floodFile = path.join(dir, 'flood.py');
    await fs.writeFile(floodFile, 'print("a" * 500000)\n', 'utf8');
    const floodResult = await evaluatePython({
      sourcePath: floodFile,
      pythonCommand,
      maxOutputBytes: 4096,
      copySiblings: false,
      mode: 'all',
      tests: [{ name: 'Flood', visible: true, input: '', expectedOutput: 'a' }]
    });
    assert.equal(floodResult.results[0].outputTruncated, true);
    assert.equal(floodResult.results[0].status, 'output_limit');

    const syntaxFile = path.join(dir, 'broken.py');
    await fs.writeFile(syntaxFile, 'def oops(:\n  pass\n', 'utf8');
    const syntaxResult = await evaluatePython({
      sourcePath: syntaxFile,
      pythonCommand,
      copySiblings: false,
      mode: 'all',
      tests: [{ name: 'Syntax', visible: true, input: '', expectedOutput: '' }]
    });
    assert.equal(syntaxResult.results[0].status, 'syntax_error');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
