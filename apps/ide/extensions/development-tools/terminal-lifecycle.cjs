function disposeTerminalSession(session) {
  const errors = [];
  for (const subscription of session.subscriptions) {
    try {
      subscription.dispose();
    } catch (error) {
      errors.push(error);
    }
  }
  try {
    session.process.kill();
  } catch (error) {
    errors.push(error);
  }
  return errors;
}

module.exports = { disposeTerminalSession };
