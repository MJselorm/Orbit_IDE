const assert = require('node:assert/strict');
const test = require('node:test');
const { disposeTerminalSession } = require('./terminal-lifecycle.cjs');

test('disposes terminal event subscriptions and kills the PTY', () => {
  const calls = [];
  const errors = disposeTerminalSession({
    subscriptions: [
      { dispose: () => calls.push('data') },
      { dispose: () => calls.push('exit') }
    ],
    process: { kill: () => calls.push('kill') }
  });

  assert.deepEqual(calls, ['data', 'exit', 'kill']);
  assert.deepEqual(errors, []);
});

test('continues PTY cleanup and returns disposal errors', () => {
  const failure = new Error('listener disposal failed');
  let killed = false;
  const errors = disposeTerminalSession({
    subscriptions: [{ dispose: () => { throw failure; } }],
    process: { kill: () => { killed = true; } }
  });

  assert.equal(killed, true);
  assert.deepEqual(errors, [failure]);
});
