function createAuthCallbackDelivery() {
  const subscribers = new Set();
  const pendingResults = [];

  function send(webContents, result) {
    if (!webContents.isDestroyed()) {
      webContents.send("orbit:auth-google-callback", result);
      return true;
    }
    subscribers.delete(webContents);
    return false;
  }

  return {
    subscribe(webContents) {
      if (webContents.isDestroyed()) return;
      subscribers.add(webContents);
      while (pendingResults.length > 0 && send(webContents, pendingResults[0])) {
        pendingResults.shift();
      }
    },
    unsubscribe(webContents) {
      subscribers.delete(webContents);
    },
    publish(result) {
      const activeSubscribers = [...subscribers].filter((webContents) => !webContents.isDestroyed());
      for (const webContents of [...subscribers]) {
        if (webContents.isDestroyed()) subscribers.delete(webContents);
      }
      if (activeSubscribers.length === 0) {
        pendingResults.push(result);
        return;
      }
      for (const webContents of activeSubscribers) send(webContents, result);
    }
  };
}

module.exports = { createAuthCallbackDelivery };