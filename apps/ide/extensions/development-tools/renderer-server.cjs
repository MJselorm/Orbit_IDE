const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");

const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".ttf", "font/ttf"]
]);

function isWithinDirectory(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === "" ||
    (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function sendStatus(response, statusCode) {
  response.writeHead(statusCode, { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  response.end();
}

async function serveFile(request, response, root) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    request.resume();
    response.setHeader("Allow", "GET, HEAD");
    sendStatus(response, 405);
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
  } catch {
    sendStatus(response, 400);
    return;
  }

  const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const candidate = path.resolve(root, relativePath);
  if (!isWithinDirectory(root, candidate)) {
    sendStatus(response, 403);
    return;
  }

  try {
    const filePath = await fs.promises.realpath(candidate);
    if (!isWithinDirectory(root, filePath)) {
      sendStatus(response, 403);
      return;
    }
    const stats = await fs.promises.stat(filePath);
    if (!stats.isFile()) {
      sendStatus(response, 404);
      return;
    }

    const isEntry = path.basename(filePath).toLowerCase() === "index.html";
    response.writeHead(200, {
      "Cache-Control": isEntry ? "no-store" : "public, max-age=31536000, immutable",
      "Content-Length": stats.size,
      "Content-Type": CONTENT_TYPES.get(path.extname(filePath).toLowerCase()) ?? "application/octet-stream",
      "X-Content-Type-Options": "nosniff"
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    await pipeline(fs.createReadStream(filePath), response);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") {
      sendStatus(response, 404);
      return;
    }
    if (response.destroyed) return;
    console.error("Orbit renderer asset could not be served.", error);
    sendStatus(response, 500);
  }
}

function createRendererServer(directory) {
  const root = fs.realpathSync(directory);
  const server = http.createServer((request, response) => {
    void serveFile(request, response, root);
  });
  server.on("error", (error) => {
    console.error("Orbit renderer server failed.", error);
  });

  return {
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    },
    listen() {
      return new Promise((resolve, reject) => {
        const onError = (error) => {
          server.off("listening", onListening);
          reject(error);
        };
        const onListening = () => {
          server.off("error", onError);
          const address = server.address();
          if (!address || typeof address === "string") {
            reject(new Error("Orbit renderer server did not bind to a TCP port."));
            return;
          }
          resolve(`http://127.0.0.1:${address.port}/`);
        };
        server.once("error", onError);
        server.once("listening", onListening);
        server.listen(0, "127.0.0.1");
      });
    }
  };
}

module.exports = { createRendererServer };
