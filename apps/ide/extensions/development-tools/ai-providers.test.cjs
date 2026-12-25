const assert = require("node:assert/strict");
const test = require("node:test");
const { createBuiltinProviders } = require("./ai-providers.cjs");

function sseResponse(data, status = 200) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of data) controller.enqueue(encoder.encode(chunk));
      controller.close();
    }
  });
  return new Response(body, { status, headers: { "content-type": "text/event-stream" } });
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

async function collect(provider, input) {
  const events = [];
  for await (const event of provider.stream(input)) events.push(event);
  return events;
}

test("registers OpenAI, OpenRouter, Anthropic, Gemini, and local OpenAI-compatible adapters", () => {
  const providers = createBuiltinProviders({ fetchImpl: async () => jsonResponse({ data: [] }) });
  assert.deepEqual(providers.map(({ id }) => id), ["openai", "openrouter", "anthropic", "gemini", "local"]);
  assert.equal(providers.find(({ id }) => id === "local").requiresApiKey, false);
  const openrouter = providers.find(({ id }) => id === "openrouter");
  assert.equal(openrouter.defaultModel, "meta/muse-ember-1.1:free");
  assert.equal(openrouter.defaultModelLabel, "Meta: Muse Ember 1.1 (free)");
  assert.deepEqual(openrouter.allowedModels, [
    { id: "meta/muse-ember-1.1:free", name: "Meta: Muse Ember 1.1 (free)" },
    { id: "nvidia/nemotron-3.5-super-vl:free", name: "NVIDIA: Nemotron 3.5 Super VL (free)" }
  ]);
  assert.equal(openrouter.apiKeyEnvVar, "OPENROUTER_API_KEY");
});

test("OpenAI-compatible adapter discovers models and parses streamed text and usage", async () => {
  const requests = [];
  const provider = createBuiltinProviders({
    fetchImpl: async (url, options) => {
      requests.push({ url: String(url), options });
      if (String(url).endsWith("/models")) return jsonResponse({ data: [{ id: "gpt-test" }] });
      return sseResponse([
        'data: {"choices":[{"delta":{"content":"Hello"}}]}\r\n\r\n',
        'data: {"choices":[{"delta":{"content":"!"}}]}\n\n',
        'data: {"choices":[],"usage":{"prompt_tokens":4,"completion_tokens":2}}\n\n',
        "data: [DONE]\n\n"
      ]);
    }
  }).find(({ id }) => id === "openai");

  assert.deepEqual(await provider.listModels({ apiKey: "secret" }), [{ id: "gpt-test", name: "gpt-test" }]);
  const events = await collect(provider, {
    model: "gpt-test",
    apiKey: "secret",
    messages: [{ role: "user", content: "Hi" }]
  });
  assert.deepEqual(events, [
    { type: "delta", text: "Hello" },
    { type: "delta", text: "!" },
    { type: "usage", inputTokens: 4, outputTokens: 2 },
    { type: "done" }
  ]);
  assert.equal(requests[0].options.headers.Authorization, "Bearer secret");
  assert.equal(requests[1].options.headers.Authorization, "Bearer secret");
  assert.equal(JSON.parse(requests[1].options.body).stream, true);
});

test("OpenRouter uses its API endpoint and streams Muse Ember with the saved API key", async () => {
  const requests = [];
  const provider = createBuiltinProviders({
    fetchImpl: async (url, options) => {
      requests.push({ url: String(url), options });
      if (String(url).endsWith("/models")) {
        return jsonResponse({ data: [
          { id: "meta/muse-ember-1.1:free", name: "Muse Ember 1.1 (free)" },
          { id: "nvidia/nemotron-3.5-super-vl:free", name: "Nemotron 3.5 Super VL (free)" },
          { id: "another/model", name: "Another model" }
        ] });
      }
      return sseResponse([
        'data: {"choices":[{"delta":{"content":"Ready"}}]}\n\n',
        'data: {"choices":[],"usage":{"prompt_tokens":7,"completion_tokens":3}}\n\n',
        "data: [DONE]\n\n"
      ]);
    }
  }).find(({ id }) => id === "openrouter");

  assert.equal(provider.defaultBaseUrl, "https://openrouter.ai/api/v1");
  assert.deepEqual(await provider.listModels({ apiKey: "openrouter-secret" }), [
    { id: "meta/muse-ember-1.1:free", name: "Muse Ember 1.1 (free)" },
    { id: "nvidia/nemotron-3.5-super-vl:free", name: "Nemotron 3.5 Super VL (free)" }
  ]);
  assert.deepEqual(await collect(provider, {
    model: provider.defaultModel,
    apiKey: "openrouter-secret",
    messages: [{ role: "user", content: "Hi" }]
  }), [
    { type: "delta", text: "Ready" },
    { type: "usage", inputTokens: 7, outputTokens: 3 },
    { type: "done" }
  ]);
  assert.equal(requests[0].url, "https://openrouter.ai/api/v1/models");
  assert.equal(requests[1].url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(requests[0].options.headers.Authorization, "Bearer openrouter-secret");
  assert.equal(requests[1].options.headers.Authorization, "Bearer openrouter-secret");
  assert.equal(JSON.parse(requests[1].options.body).model, "meta/muse-ember-1.1:free");
});

test("OpenRouter 401 errors explain how to verify the environment key", async () => {
  const provider = createBuiltinProviders({
    fetchImpl: async () => jsonResponse({ error: { message: "User not found" } }, 401)
  }).find(({ id }) => id === "openrouter");

  await assert.rejects(
    provider.listModels({ apiKey: "test-secret" }),
    (error) => error.code === "PROVIDER_HTTP_ERROR" &&
      /User not found/.test(error.message) &&
      /OPENROUTER_API_KEY/.test(error.message) &&
      !error.message.includes("test-secret")
  );
});

test("Anthropic adapter sends Messages API headers and parses text and token usage", async () => {
  let request;
  const provider = createBuiltinProviders({
    fetchImpl: async (url, options) => {
      request = { url: String(url), options };
      return sseResponse([
        'data: {"type":"message_start","message":{"usage":{"input_tokens":8}}}\n\n',
        'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\n',
        'data: {"type":"message_delta","usage":{"output_tokens":5}}\n\n'
      ]);
    }
  }).find(({ id }) => id === "anthropic");
  const events = await collect(provider, {
    model: "claude-test",
    apiKey: "anthropic-secret",
    messages: [{ role: "user", content: "Hello" }]
  });

  assert.equal(request.url, "https://api.anthropic.com/v1/messages");
  assert.equal(request.options.headers["x-api-key"], "anthropic-secret");
  assert.deepEqual(events, [
    { type: "delta", text: "Hi" },
    { type: "usage", inputTokens: 8, outputTokens: 5 },
    { type: "done" }
  ]);
});

test("Gemini adapter uses API-key header and maps assistant turns to model contents", async () => {
  let request;
  const provider = createBuiltinProviders({
    fetchImpl: async (url, options) => {
      request = { url: new URL(url), options };
      return sseResponse([
        'data: {"candidates":[{"content":{"parts":[{"text":"Answer"}]}}],"usageMetadata":{"promptTokenCount":6,"candidatesTokenCount":4}}\n\n'
      ]);
    }
  }).find(({ id }) => id === "gemini");
  const events = await collect(provider, {
    model: "gemini-test",
    apiKey: "gemini-secret",
    messages: [
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello" }
    ]
  });

  assert.equal(request.url.pathname, "/v1beta/models/gemini-test:streamGenerateContent");
  assert.equal(request.url.searchParams.get("alt"), "sse");
  assert.equal(request.options.headers["x-goog-api-key"], "gemini-secret");
  assert.deepEqual(JSON.parse(request.options.body).contents.map(({ role }) => role), ["user", "model"]);
  assert.deepEqual(events, [
    { type: "delta", text: "Answer" },
    { type: "usage", inputTokens: 6, outputTokens: 4 },
    { type: "done" }
  ]);
});

test("OpenAI and Gemini adapters map visual parts to provider image formats", async () => {
  const dataUrl = "data:image/png;base64,iVBORw0KGgo";
  let openAIRequest;
  let geminiRequest;
  const providers = createBuiltinProviders({
    fetchImpl: async (url, options) => {
      if (String(url).includes("chat/completions")) {
        openAIRequest = { url: String(url), options };
        return sseResponse(['data: {"choices":[{"delta":{"content":"Seen"}}]}\n\n', "data: [DONE]\n\n"]);
      }
      geminiRequest = { url: new URL(url), options };
      return sseResponse(['data: {"candidates":[{"content":{"parts":[{"text":"Seen"}]}}]}\n\n']);
    }
  });
  const visualMessages = [{
    role: "user",
    content: [
      { type: "text", text: "Analyze this image" },
      { type: "image", name: "screen.png", mimeType: "image/png", dataUrl }
    ]
  }];

  const openAI = providers.find(({ id }) => id === "openai");
  for await (const _event of openAI.stream({
    model: "gpt-vision",
    apiKey: "openai-secret",
    messages: visualMessages
  })) {}
  const openAIBody = JSON.parse(openAIRequest.options.body);
  assert.equal(openAIBody.messages[0].content[1].type, "image_url");
  assert.equal(openAIBody.messages[0].content[1].image_url.url, dataUrl);

  const gemini = providers.find(({ id }) => id === "gemini");
  for await (const _event of gemini.stream({
    model: "gemini-vision",
    apiKey: "gemini-secret",
    messages: visualMessages
  })) {}
  const geminiBody = JSON.parse(geminiRequest.options.body);
  assert.equal(geminiBody.contents[0].parts[1].inlineData.mimeType, "image/png");
  assert.equal(geminiBody.contents[0].parts[1].inlineData.data, "iVBORw0KGgo");
});

test("local adapter uses loopback by default without requiring an API key", async () => {
  let request;
  const provider = createBuiltinProviders({
    fetchImpl: async (url, options) => {
      request = { url: String(url), options };
      return jsonResponse({ data: [{ id: "qwen-local" }] });
    }
  }).find(({ id }) => id === "local");

  assert.deepEqual(await provider.listModels({}), [{ id: "qwen-local", name: "qwen-local" }]);
  assert.equal(request.url, "http://127.0.0.1:11434/v1/models");
  assert.equal(request.options.headers.Authorization, undefined);
  await assert.rejects(
    provider.listModels({ baseUrl: "http://169.254.169.254/latest/meta-data" }),
    /must use localhost or a loopback/
  );
});

test("provider HTTP errors preserve status and useful API detail", async () => {
  const provider = createBuiltinProviders({
    fetchImpl: async () => jsonResponse({ error: { message: "Invalid model" } }, 400)
  }).find(({ id }) => id === "openai");
  await assert.rejects(
    provider.listModels({ apiKey: "secret" }),
    (error) => error.code === "PROVIDER_HTTP_ERROR" && /HTTP 400: Invalid model/.test(error.message)
  );
});
