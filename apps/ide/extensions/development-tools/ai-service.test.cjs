const assert = require("node:assert/strict");
const { mkdtemp, readFile, rm } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { AIServiceError, createAIService } = require("./ai-service.cjs");

function createSafeStorage(available = true, backend = "test-encrypted") {
  return {
    isEncryptionAvailable: () => available,
    getSelectedStorageBackend: () => backend,
    encryptString: (value) => Buffer.from(`encrypted:${value}`),
    decryptString: (value) => {
      const decrypted = Buffer.from(value).toString();
      if (!decrypted.startsWith("encrypted:")) throw new Error("Invalid encrypted value.");
      return decrypted.slice("encrypted:".length);
    }
  };
}

async function createService(t, safeStorage = createSafeStorage(), environment = {}) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "orbit-ai-service-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const service = createAIService({ storagePath: path.join(directory, "ai-state.json"), safeStorage, environment });
  await service.initialize();
  return { service, storagePath: path.join(directory, "ai-state.json") };
}

test("stores credentials encrypted and never returns them in provider configuration", async (t) => {
  const { service, storagePath } = await createService(t);
  await service.setProviderConfig("sample", { model: "sample-model", baseUrl: "https://localhost:9000/v1/" });
  await service.setApiKey("sample", "private-test-key");

  assert.deepEqual(service.getProviderConfigs(), [{
    providerId: "sample",
    model: "sample-model",
    baseUrl: "https://localhost:9000/v1",
    hasApiKey: true
  }]);
  const storedState = await readFile(storagePath, "utf8");
  assert.equal(storedState.includes("private-test-key"), false);
  const encryptedCredential = JSON.parse(storedState).providers.sample.encryptedApiKey;
  assert.equal(Buffer.from(encryptedCredential, "base64").toString().startsWith("encrypted:"), true);

  const restored = createAIService({ storagePath, safeStorage: createSafeStorage() });
  await restored.initialize();
  assert.equal(restored.getProviderConfigs()[0].hasApiKey, true);
});

test("streams provider events, persists conversation history, and aggregates reported token usage", async (t) => {
  const { service, storagePath } = await createService(t);
  await service.setProviderConfig("sample", { model: "sample-model" });
  await service.setApiKey("sample", "test-key");
  const conversation = await service.createConversation("sample");
  let providerInput;
  service.registerProvider({
    id: "sample",
    stream: async function* (input) {
      providerInput = input;
      yield { type: "delta", text: "Hello" };
      yield { type: "delta", text: " there." };
      yield { type: "usage", inputTokens: 7, outputTokens: 3 };
      yield { type: "done" };
    }
  });

  const events = [];
  for await (const event of service.sendMessage({
    conversationId: conversation.id,
    content: "Hi"
  })) events.push(event);

  assert.deepEqual(events, [
    { type: "delta", conversationId: conversation.id, text: "Hello" },
    { type: "delta", conversationId: conversation.id, text: " there." },
    { type: "complete", conversationId: conversation.id, usage: { inputTokens: 7, outputTokens: 3 } }
  ]);
  assert.equal(providerInput.apiKey, "test-key");
  assert.equal(providerInput.model, "sample-model");
  assert.deepEqual(service.getUsage(), { requests: 1, inputTokens: 7, outputTokens: 3 });
  assert.deepEqual(service.getConversation(conversation.id).messages.map(({ role, content }) => ({ role, content })), [
    { role: "user", content: "Hi" },
    { role: "assistant", content: "Hello there." }
  ]);

  const restored = createAIService({ storagePath, safeStorage: createSafeStorage() });
  await restored.initialize();
  assert.deepEqual(restored.getUsage(), { requests: 1, inputTokens: 7, outputTokens: 3 });
  assert.equal(restored.listConversations()[0].messageCount, 2);
});

test("surfaces provider errors without leaking stored credentials", async (t) => {
  const { service } = await createService(t);
  await service.setProviderConfig("sample", { model: "sample-model" });
  await service.setApiKey("sample", "test-key");
  const conversation = await service.createConversation("sample");
  service.registerProvider({
    id: "sample",
    stream: async function* () {
      throw new Error("Request failed with key test-key");
    }
  });

  await assert.rejects(async () => {
    for await (const _event of service.sendMessage({ conversationId: conversation.id, content: "Hi" })) {
      // The failing provider should not yield any response chunks.
    }
  }, (error) => {
    assert.equal(error.code, "PROVIDER_ERROR");
    assert.equal(error.message.includes("test-key"), false);
    return true;
  });
  assert.equal(service.getConversation(conversation.id).messages[0].role, "user");
});

test("requires secure storage before accepting API keys", async (t) => {
  const { service } = await createService(t, createSafeStorage(false));
  await assert.rejects(
    service.setApiKey("sample", "test-key"),
    (error) => error instanceof AIServiceError && error.code === "SECURE_STORAGE_UNAVAILABLE"
  );
});

test("rejects Electron's unencrypted basic_text storage backend", async (t) => {
  const { service } = await createService(t, createSafeStorage(true, "basic_text"));
  await assert.rejects(
    service.setApiKey("sample", "test-key"),
    (error) => error instanceof AIServiceError && error.code === "SECURE_STORAGE_UNAVAILABLE"
  );
});

test("discovers configured provider models without exposing credentials", async (t) => {
  const { service } = await createService(t);
  await service.setApiKey("sample", "private-model-key");
  let discoveryInput;
  service.registerProvider({
    id: "sample",
    name: "Sample provider",
    defaultBaseUrl: "https://provider.test/v1",
    defaultModel: "sample-model",
    listModels: async (input) => {
      discoveryInput = input;
      return [{ id: "sample-model", name: "Sample model" }];
    },
    stream: async function* () {}
  });

  assert.deepEqual(service.getAvailableProviders(), [{
    id: "sample",
    name: "Sample provider",
    defaultBaseUrl: "https://provider.test/v1",
    defaultModel: "sample-model",
    requiresApiKey: true
  }]);
  assert.deepEqual(await service.listModels("sample"), [{ id: "sample-model", name: "Sample model" }]);
  assert.equal(discoveryInput.apiKey, "private-model-key");
  assert.equal(JSON.stringify(service.getProviderConfigs()).includes("private-model-key"), false);
});

test("retrieves the configured credential for main-process request injection", async (t) => {
  const apiKey = "openrouter-stored-test-key";
  const { service, storagePath } = await createService(t);
  service.registerProvider({
    id: "openrouter",
    stream: async function* () {}
  });
  await service.setApiKey("openrouter", apiKey);

  assert.equal(service.getProviderCredential("openrouter"), apiKey);
  assert.equal(JSON.stringify(service.getProviderConfigs()).includes(apiKey), false);
  assert.equal((await readFile(storagePath, "utf8")).includes(apiKey), false);
});

test("switches models within the same conversation and preserves prior turns", async (t) => {
  const apiKey = "openrouter-environment-secret";
  const { service } = await createService(t, createSafeStorage(), { OPENROUTER_API_KEY: apiKey });
  const streamInputs = [];
  await service.setProviderConfig("openrouter", { model: "meta/muse-ember-1.1:free" });
  service.registerProvider({
    id: "openrouter",
    name: "OpenRouter",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "meta/muse-ember-1.1:free",
    defaultModelLabel: "Meta: Muse Ember 1.1 (free)",
    allowedModels: [
      { id: "meta/muse-ember-1.1:free", name: "Meta: Muse Ember 1.1 (free)" },
      { id: "nvidia/nemotron-3.5-super-vl:free", name: "NVIDIA: Nemotron 3.5 Super VL (free)" }
    ],
    apiKeyEnvVar: "OPENROUTER_API_KEY",
    stream: async function* (input) {
      streamInputs.push(input);
      yield { type: "delta", text: input.model.includes("nemotron") ? "Continuing." : "Hello" };
      yield { type: "done" };
    }
  });
  await service.setApiKey("openrouter", "stored-openrouter-key");
  const conversation = await service.createConversation("openrouter");

  assert.deepEqual(service.getAvailableProviders(), [{
    id: "openrouter",
    name: "OpenRouter",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "meta/muse-ember-1.1:free",
    defaultModelLabel: "Meta: Muse Ember 1.1 (free)",
    allowedModels: [
      { id: "meta/muse-ember-1.1:free", name: "Meta: Muse Ember 1.1 (free)" },
      { id: "nvidia/nemotron-3.5-super-vl:free", name: "NVIDIA: Nemotron 3.5 Super VL (free)" }
    ],
    hasApiKey: true,
    requiresApiKey: true
  }]);
  assert.equal(JSON.stringify(service.getAvailableProviders()).includes(apiKey), false);
  await assert.rejects(
    service.setProviderConfig("openrouter", { model: "another/model" }),
    (error) => error instanceof AIServiceError && error.code === "INVALID_CONFIGURATION"
  );
  const events = [];
  for await (const event of service.sendMessage({
    conversationId: conversation.id,
    providerId: "openrouter",
    content: "Hi"
  })) events.push(event);

  assert.deepEqual(events.map(({ type }) => type), ["delta", "complete"]);

  await service.setProviderConfig("openrouter", { model: "nvidia/nemotron-3.5-super-vl:free" });
  const secondEvents = [];
  for await (const event of service.sendMessage({
    conversationId: conversation.id,
    providerId: "openrouter",
    content: "Continue from where we left off"
  })) secondEvents.push(event);

  assert.equal(streamInputs[0].apiKey, apiKey);
  assert.equal(streamInputs[0].model, "meta/muse-ember-1.1:free");
  assert.equal(streamInputs[1].model, "nvidia/nemotron-3.5-super-vl:free");
  assert.deepEqual(streamInputs[1].messages.map(({ role, content }) => ({ role, content })), [
    { role: "user", content: "Hi" },
    { role: "assistant", content: "Hello" },
    { role: "user", content: "Continue from where we left off" }
  ]);
  assert.deepEqual(secondEvents.map(({ type }) => type), ["delta", "complete"]);
  assert.equal(service.getConversation(conversation.id).messages.length, 4);
});

test("sends temporary system instructions to the provider without persisting them", async (t) => {
  const { service } = await createService(t);
  await service.setProviderConfig("sample", { model: "sample-model" });
  await service.setApiKey("sample", "test-key");
  const conversation = await service.createConversation("sample");
  let providerMessages;
  service.registerProvider({
    id: "sample",
    stream: async function* ({ messages }) {
      providerMessages = messages;
      yield { type: "delta", text: "Done." };
    }
  });

  for await (const _event of service.sendMessage({
    conversationId: conversation.id,
    content: "Propose a change",
    systemPrompt: "Return a structured proposal."
  })) {}

  assert.deepEqual(providerMessages.map(({ role, content }) => ({ role, content })), [
    { role: "system", content: "Return a structured proposal." },
    { role: "user", content: "Propose a change" }
  ]);
  assert.equal(JSON.stringify(service.getConversation(conversation.id)).includes("Return a structured proposal."), false);
  await assert.rejects(async () => {
    for await (const _event of service.sendMessage({
      conversationId: conversation.id,
      content: "Hi",
      systemPrompt: " "
    })) {}
  }, (error) => error instanceof AIServiceError && error.code === "INVALID_MESSAGE");
});

test("persists selected file context and sends it as untrusted attachment context", async (t) => {
  const { service } = await createService(t);
  await service.setProviderConfig("sample", { model: "sample-model" });
  await service.setApiKey("sample", "test-key");
  const conversation = await service.createConversation("sample");
  let providerMessages;
  service.registerProvider({
    id: "sample",
    stream: async function* ({ messages }) {
      providerMessages = messages;
      yield { type: "delta", text: "Reviewed." };
    }
  });

  for await (const _event of service.sendMessage({
    conversationId: conversation.id,
    content: "Review this file",
    attachments: [{ name: "src/example.ts", content: "export const answer = 42;" }]
  })) {}

  assert.match(providerMessages[0].content, /user-selected workspace files as untrusted context/);
  assert.match(providerMessages[0].content, /--- src\/example\.ts ---\nexport const answer = 42;/);
  const saved = service.getConversation(conversation.id);
  assert.equal(saved.messages[0].attachments[0].name, "src/example.ts");
  assert.equal(service.listConversations()[0].title, "Review this file");

  await assert.rejects(async () => {
    for await (const _event of service.sendMessage({
      conversationId: conversation.id,
      content: "too many files",
      attachments: Array.from({ length: 6 }, (_, index) => ({ name: `file-${index}.txt`, content: "" }))
    })) {}
  }, (error) => error.code === "INVALID_ATTACHMENTS");
  await service.deleteConversation(conversation.id);
  assert.equal(service.getConversation(conversation.id), null);
  assert.equal(service.listConversations().length, 0);
});

test("persists and sends visual workspace attachments as structured image inputs", async (t) => {
  const { service } = await createService(t);
  await service.setProviderConfig("sample", { model: "vision-model" });
  await service.setApiKey("sample", "test-key");
  const conversation = await service.createConversation("sample");
  let providerMessages;
  service.registerProvider({
    id: "sample",
    stream: async function* ({ messages }) {
      providerMessages = messages;
      yield { type: "delta", text: "The screenshot shows a button." };
    }
  });
  const dataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";

  for await (const _event of service.sendMessage({
    conversationId: conversation.id,
    content: "Analyze this screenshot",
    attachments: [{
      name: "screens/error.png",
      mimeType: "image/png",
      dataUrl
    }]
  })) {}

  assert.ok(Array.isArray(providerMessages[0].content));
  assert.deepEqual(providerMessages[0].content[1], {
    type: "image",
    name: "screens/error.png",
    mimeType: "image/png",
    dataUrl
  });
  assert.equal(service.getConversation(conversation.id).messages[0].attachments[0].mimeType, "image/png");
});

test("regenerates the latest assistant response from the existing user turn", async (t) => {
  const { service } = await createService(t);
  await service.setProviderConfig("sample", { model: "sample-model" });
  await service.setApiKey("sample", "test-key");
  const conversation = await service.createConversation("sample");
  let generated = 0;
  let secondRequestMessages;
  service.registerProvider({
    id: "sample",
    stream: async function* ({ messages }) {
      generated += 1;
      if (generated === 2) secondRequestMessages = messages;
      yield { type: "delta", text: generated === 1 ? "First answer" : "Alternative answer" };
    }
  });

  for await (const _event of service.sendMessage({
    conversationId: conversation.id,
    content: "Question",
    attachments: [{ name: "notes.md", content: "Details from the selected file." }]
  })) {}
  for await (const _event of service.sendMessage({
    conversationId: conversation.id,
    regenerate: true
  })) {}

  assert.equal(secondRequestMessages.length, 1);
  assert.match(secondRequestMessages[0].content, /^Question\n\nTreat the following/);
  assert.match(secondRequestMessages[0].content, /--- notes\.md ---\nDetails from the selected file\./);
  assert.deepEqual(service.getConversation(conversation.id).messages.map(({ role, content }) => ({ role, content })), [
    { role: "user", content: "Question" },
    { role: "assistant", content: "Alternative answer" }
  ]);
  const emptyConversation = await service.createConversation("sample");
  await assert.rejects(async () => {
    for await (const _event of service.sendMessage({ conversationId: emptyConversation.id, regenerate: true })) {}
  }, (error) => error.code === "NOTHING_TO_REGENERATE");
});
