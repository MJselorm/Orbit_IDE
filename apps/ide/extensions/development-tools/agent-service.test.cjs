const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { mkdtemp, rm } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { AgentServiceClientError, createAgentServiceClient } = require("./agent-service.cjs");

function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.exitCode = null;
  child.killed = false;
  child.kill = () => {
    child.killed = true;
    child.exitCode = 0;
    child.emit("exit", 0, null);
    return true;
  };
  return child;
}

function response(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => payload === null ? "" : JSON.stringify(payload)
  };
}

async function createClient(t, fetchImpl) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "orbit-agent-client-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const child = fakeChild();
  const launches = [];
  const client = createAgentServiceClient({
    serviceDirectory: path.join(directory, "service"),
    databasePath: path.join(directory, "state", "agent-service.sqlite3"),
    fetchImpl,
    spawnImpl: (...args) => {
      launches.push(args);
      return child;
    }
  });
  t.after(() => client.stop());
  return { client, child, launches };
}

test("starts the service on loopback with an ephemeral auth token and sends authenticated requests", async (t) => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  const previousDirectDatabaseUrl = process.env.DATABASE_URL_UNPOOLED;
  t.after(() => {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    if (previousDirectDatabaseUrl === undefined) delete process.env.DATABASE_URL_UNPOOLED;
    else process.env.DATABASE_URL_UNPOOLED = previousDirectDatabaseUrl;
  });
  process.env.DATABASE_URL = "postgresql://app-user:placeholder@db.example/orbit";
  process.env.DATABASE_URL_UNPOOLED = "postgresql://app-user:placeholder@db.example/orbit";

  const requests = [];
  const { client, child, launches } = await createClient(t, async (url, options) => {
    requests.push({ url, options });
    if (url.endsWith("/api/v1/health")) return response(200, { status: "ok" });
    return response(200, [{ id: "task-1" }]);
  });

  const result = await client.request("/tasks?workspace_id=workspace-id");
  assert.deepEqual(result, [{ id: "task-1" }]);
  assert.equal(launches.length, 1);
  const [command, args, options] = launches[0];
  assert.equal(command, process.platform === "win32" ? "py" : "python3");
  const hostIndex = args.indexOf("--host");
  const portIndex = args.indexOf("--port");
  assert.equal(args.includes("-m"), true);
  assert.equal(args.includes("uvicorn"), true);
  assert.equal(options.cwd, path.join(path.dirname(options.cwd), "service"));
  assert.equal(args[hostIndex + 1], "127.0.0.1");
  assert.equal(Number.isInteger(Number(args[portIndex + 1])), true);
  assert.equal(args.slice(-2).join(" "), "--log-level warning");
  assert.equal(options.env.ORBIT_AGENT_API_TOKEN.length >= 32, true);
  assert.equal(options.env.OPENROUTER_API_KEY, undefined);
  assert.equal(options.env.DATABASE_URL, undefined);
  assert.equal(options.env.DATABASE_URL_UNPOOLED, undefined);
  assert.match(options.env.ORBIT_AGENT_DATABASE_URL, /^sqlite:\/\/\//);
  assert.equal(requests[0].options.headers.Authorization, `Bearer ${options.env.ORBIT_AGENT_API_TOKEN}`);
  assert.match(requests[0].url, /^http:\/\/127\.0\.0\.1:\d+\/api\/v1\/health$/);
  assert.equal(requests[1].options.headers.Authorization, requests[0].options.headers.Authorization);
  assert.equal(child.killed, false);
});

test("surfaces API errors without disguising failures as successful task results", async (t) => {
  let healthChecks = 0;
  const { client } = await createClient(t, async (url) => {
    if (url.endsWith("/api/v1/health")) {
      healthChecks += 1;
      return response(200, { status: "ok" });
    }
    return response(409, {
      error: { code: "TASK_BUSY", message: "The task already has an active attempt." }
    });
  });

  await assert.rejects(
    client.request("/tasks/task-id/cancel", { method: "POST" }),
    (error) => {
      assert.equal(error instanceof AgentServiceClientError, true);
      assert.equal(error.code, "TASK_BUSY");
      assert.equal(error.statusCode, 409);
      assert.equal(error.message, "The task already has an active attempt.");
      return true;
    }
  );
  assert.equal(healthChecks, 1);
});
