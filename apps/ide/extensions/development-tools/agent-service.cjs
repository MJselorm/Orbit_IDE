const { randomBytes } = require("node:crypto");
const { spawn } = require("node:child_process");
const { createServer } = require("node:net");
const fs = require("node:fs/promises");
const path = require("node:path");

class AgentServiceClientError extends Error {
  constructor(message, code = "AGENT_SERVICE_ERROR", statusCode = null) {
    super(message);
    this.name = "AgentServiceClientError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function availablePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

class AgentServiceClient {
  constructor({ serviceDirectory, databasePath, fetchImpl = fetch, spawnImpl = spawn }) {
    this.serviceDirectory = serviceDirectory;
    this.databasePath = databasePath;
    this.fetchImpl = fetchImpl;
    this.spawnImpl = spawnImpl;
    this.apiToken = randomBytes(32).toString("base64url");
    this.child = null;
    this.baseUrl = "";
    this.startPromise = null;
    this.output = "";
  }

  async findPython() {
    const configured = process.env.ORBIT_AGENT_PYTHON?.trim();
    if (configured) return { command: configured, prefixArgs: [] };
    const virtualEnvironment = path.join(
      this.serviceDirectory,
      process.platform === "win32" ? ".venv\\Scripts\\python.exe" : ".venv/bin/python"
    );
    try {
      await fs.access(virtualEnvironment);
      return { command: virtualEnvironment, prefixArgs: [] };
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    return process.platform === "win32"
      ? { command: "py", prefixArgs: ["-3"] }
      : { command: "python3", prefixArgs: [] };
  }

  async ensureStarted() {
    if (this.child && this.baseUrl) return;
    if (!this.startPromise) {
      this.startPromise = this.start().finally(() => {
        this.startPromise = null;
      });
    }
    return this.startPromise;
  }

  async start() {
    const python = await this.findPython();
    const port = await availablePort();
    const databaseDirectory = path.dirname(this.databasePath);
    await fs.mkdir(databaseDirectory, { recursive: true });
    const databaseUrl = `sqlite:///${this.databasePath.replaceAll("\\", "/")}`;
    const serviceEnvironment = { ...process.env };
    for (const name of Object.keys(serviceEnvironment)) {
      if (/(?:API_KEY|_TOKEN|_SECRET|_PASSWORD)$/i.test(name)) delete serviceEnvironment[name];
    }
    const args = [
      ...python.prefixArgs,
      "-m",
      "uvicorn",
      "app.main:app",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--log-level",
      "warning"
    ];
    let child;
    try {
      child = this.spawnImpl(python.command, args, {
        cwd: this.serviceDirectory,
        env: {
          ...serviceEnvironment,
          ORBIT_AGENT_API_TOKEN: this.apiToken,
          ORBIT_AGENT_DATABASE_URL: databaseUrl,
          ORBIT_AGENT_PRINCIPAL_ID: "local-desktop"
        },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true
      });
    } catch (error) {
      throw new AgentServiceClientError(
        `Could not start the Python agent service: ${error.message}`,
        "AGENT_SERVICE_START_FAILED"
      );
    }

    this.child = child;
    this.baseUrl = `http://127.0.0.1:${port}`;
    this.output = "";
    const appendOutput = (chunk) => {
      this.output = `${this.output}${chunk.toString()}`.slice(-8000);
    };
    child.stdout?.on("data", appendOutput);
    child.stderr?.on("data", appendOutput);
    child.once("error", (error) => {
      if (this.child === child) {
        this.child = null;
        this.baseUrl = "";
        this.output = `${this.output}\n${error.message}`.slice(-8000);
      }
    });
    child.once("exit", (code, signal) => {
      if (this.child === child) {
        this.child = null;
        this.baseUrl = "";
        this.output = `${this.output}\nService exited (${signal || code}).`.slice(-8000);
      }
    });

    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      if (this.child !== child) {
        throw new AgentServiceClientError(
          `The Python agent service stopped during startup.${this.output ? ` ${this.output.trim()}` : ""}`,
          "AGENT_SERVICE_START_FAILED"
        );
      }
      try {
        const response = await this.fetchImpl(`${this.baseUrl}/api/v1/health`, {
          headers: { Authorization: `Bearer ${this.apiToken}` },
          signal: AbortSignal.timeout(1000)
        });
        if (response.ok) return;
        if (response.status !== 503) {
          throw new AgentServiceClientError(
            `The Python agent service health check returned HTTP ${response.status}.`,
            "AGENT_SERVICE_START_FAILED",
            response.status
          );
        }
      } catch (error) {
        if (error instanceof AgentServiceClientError) {
          this.stop();
          throw error;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    this.stop();
    throw new AgentServiceClientError(
      `The Python agent service did not become ready within 15 seconds.${this.output ? ` ${this.output.trim()}` : ""}`,
      "AGENT_SERVICE_START_TIMEOUT"
    );
  }

  async request(route, { method = "GET", body } = {}) {
    await this.ensureStarted();
    let response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/api/v1${route}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" })
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
    } catch (error) {
      throw new AgentServiceClientError(
        `Could not reach the Python agent service: ${error.message}`,
        "AGENT_SERVICE_UNAVAILABLE"
      );
    }
    if (response.status === 204) return null;
    const text = await response.text();
    let payload;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      throw new AgentServiceClientError(
        `The Python agent service returned invalid JSON (HTTP ${response.status}).`,
        "AGENT_SERVICE_INVALID_RESPONSE",
        response.status
      );
    }
    if (!response.ok) {
      const error = payload?.error;
      throw new AgentServiceClientError(
        error?.message || `The Python agent service returned HTTP ${response.status}.`,
        error?.code || "AGENT_SERVICE_REQUEST_FAILED",
        response.status
      );
    }
    return payload;
  }

  async streamEvents(route, { after = 0, onEvent, signal } = {}) {
    await this.ensureStarted();
    let response;
    try {
      response = await this.fetchImpl(
        `${this.baseUrl}/api/v1${route}?after=${encodeURIComponent(after)}&timeout=60`,
        {
          headers: {
            Authorization: `Bearer ${this.apiToken}`,
            Accept: "text/event-stream"
          },
          signal
        }
      );
    } catch (error) {
      if (signal?.aborted) return;
      throw new AgentServiceClientError(
        `Could not reach the Python agent service: ${error.message}`,
        "AGENT_SERVICE_UNAVAILABLE"
      );
    }
    if (!response.ok) {
      throw new AgentServiceClientError(
        `The Python agent service returned HTTP ${response.status}.`,
        "AGENT_SERVICE_REQUEST_FAILED",
        response.status
      );
    }
    if (!response.body?.getReader) return;

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (!signal?.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() || "";
      for (const block of blocks) {
        const line = block.split("\n").find((item) => item.startsWith("data: "));
        if (!line) continue;
        try {
          onEvent?.(JSON.parse(line.slice(6)));
        } catch {
          // Ignore malformed stream frames; the incremental polling endpoint remains available.
        }
      }
    }
  }

  stop() {
    const child = this.child;
    this.child = null;
    this.baseUrl = "";
    if (child && child.exitCode === null && !child.killed) child.kill();
  }
}

function createAgentServiceClient(options) {
  return new AgentServiceClient(options);
}

module.exports = { AgentServiceClientError, createAgentServiceClient };
