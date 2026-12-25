const assert = require("node:assert/strict");
const test = require("node:test");
const { classifyIntent, resolveWorkflow } = require("./intent-router.cjs");

test("routes explanation requests to explain/review", () => {
  const route = classifyIntent({
    prompt: "Explain this selected code",
    hasWorkspace: true,
    hasSelectedCode: true
  });
  assert.equal(route.intent, "analyze");
  assert.equal(route.suggestedCodingMode, "explain");
  assert.equal(route.suggestedWorkflow, "review");
  assert.equal(route.needsWorkspace, false);
  assert.equal(route.target, "chat");
});

test("distinguishes generation, modification, and creation", () => {
  assert.equal(classifyIntent({ prompt: "Generate a sorting function" }).intent, "generate");
  assert.equal(classifyIntent({ prompt: "Modify the current file" }).intent, "modify");
  assert.equal(classifyIntent({ prompt: "Create a new settings page" }).intent, "create");
});

test("routes external tool requests to agents", () => {
  const route = classifyIntent({
    prompt: "Run the test suite and investigate failures",
    hasWorkspace: true
  });
  assert.equal(route.target, "agents");
  assert.equal(route.needsExternalTool, true);
});

test("routes workspace file actions to agents for automatic tool selection", () => {
  let lastRoute;
  for (const prompt of [
    "Create a settings page",
    "Modify the current file",
    "Implement a sorting function",
    "Fix the failing test"
  ]) {
    lastRoute = classifyIntent({
      prompt,
      hasWorkspace: true,
      hasSelectedCode: prompt.includes("current file")
    });
    assert.equal(lastRoute.target, "agents");
  }
  assert.equal(lastRoute.suggestedWorkflow, "implement");
});

test("routes website creation requests to the implementation agent", () => {
  for (const prompt of [
    "Create a simple website for eggs",
    "Build a webpage for my bakery",
    "Make a landing page for a farm"
  ]) {
    const route = classifyIntent({ prompt, hasWorkspace: true });
    assert.equal(route.intent, "create");
    assert.equal(route.target, "agents");
    assert.equal(route.suggestedWorkflow, "implement");
  }
});

test("requires clarification for vague implementation requests", () => {
  const route = classifyIntent({
    prompt: "fix it",
    hasWorkspace: false
  });
  assert.equal(route.ambiguous, true);
  assert.match(route.clarification, /what should i change/i);
});

test("does not request clarification when an attachment provides context", () => {
  const route = classifyIntent({
    prompt: "fix it",
    hasWorkspace: true,
    hasSelectedCode: true
  });
  assert.equal(route.ambiguous, false);
});

test("resolves automatic and explicitly delegated agent workflows", () => {
  assert.equal(resolveWorkflow("implement"), "implement");
  assert.equal(resolveWorkflow("implement", "test"), "test");
  assert.throws(() => resolveWorkflow("implement", "unknown"), /selected workflow/i);
});
