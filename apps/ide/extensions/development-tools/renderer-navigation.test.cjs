const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const test = require("node:test");
const { isAppRendererUrl, isSafeExternalUrl } = require("./renderer-navigation.cjs");

test("allows only the configured local renderer origin or production entry file", () => {
  const productionFile = path.resolve("dist", "index.html");
  assert.equal(isAppRendererUrl("http://localhost:5173/src/main.tsx", {
    developmentUrl: "http://localhost:5173",
    productionFile
  }), true);
  assert.equal(isAppRendererUrl("http://localhost:5174/", {
    developmentUrl: "http://localhost:5173",
    productionFile
  }), false);
  assert.equal(isAppRendererUrl(pathToFileURL(productionFile).href, { productionFile }), true);
  assert.equal(isAppRendererUrl("https://example.com/", { productionFile }), false);
  assert.equal(isAppRendererUrl("http://127.0.0.1:49123/", {
    productionUrl: "http://127.0.0.1:49123/"
  }), true);
  assert.equal(isAppRendererUrl("http://127.0.0.1:49124/", {
    productionUrl: "http://127.0.0.1:49123/"
  }), false);
  assert.equal(isAppRendererUrl("http://127.0.0.1:49123/assets/main.js", {
    productionUrl: "http://127.0.0.1:49123/"
  }), false);
});

test("allows only HTTP(S) protocols for external navigation", () => {
  assert.equal(isSafeExternalUrl("https://example.com"), true);
  assert.equal(isSafeExternalUrl("http://example.com"), true);
  assert.equal(isSafeExternalUrl("https://user:pass@example.com"), false);
  assert.equal(isSafeExternalUrl("file:///C:/Windows/win.ini"), false);
  assert.equal(isSafeExternalUrl("javascript:alert(1)"), false);
  assert.equal(isSafeExternalUrl("not a URL"), false);
});
