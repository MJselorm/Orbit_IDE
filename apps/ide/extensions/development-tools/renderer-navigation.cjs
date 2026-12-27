const path = require("node:path");
const { fileURLToPath } = require("node:url");

function isAppRendererUrl(candidate, { developmentUrl, productionFile, productionUrl }) {
  try {
    const url = new URL(candidate);
    if (developmentUrl) {
      const development = new URL(developmentUrl);
      return url.origin === development.origin;
    }
    if (productionUrl) {
      const production = new URL(productionUrl);
      return url.origin === production.origin && (url.pathname === "/" || url.pathname === "/index.html");
    }
    if (url.protocol !== "file:") return false;
    return path.resolve(fileURLToPath(url)).toLowerCase() === path.resolve(productionFile).toLowerCase();
  } catch {
    return false;
  }
}

function isSafeExternalUrl(candidate) {
  try {
    const url = new URL(candidate);
    return (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password;
  } catch {
    return false;
  }
}

module.exports = { isAppRendererUrl, isSafeExternalUrl };
