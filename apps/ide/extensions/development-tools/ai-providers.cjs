const PROVIDER_DEFAULTS = {
  openai: { name: "OpenAI", defaultBaseUrl: "https://api.openai.com/v1", requiresApiKey: true },
  openrouter: {
    name: "OpenRouter",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "meta/muse-ember-1.1:free",
    defaultModelLabel: "Meta: Muse Ember 1.1 (free)",
    allowedModels: [
      { id: "meta/muse-ember-1.1:free", name: "Meta: Muse Ember 1.1 (free)" },
      { id: "nvidia/nemotron-3.5-super-vl:free", name: "NVIDIA: Nemotron 3.5 Super VL (free)" }
    ],
    apiKeyEnvVar: "OPENROUTER_API_KEY",
    requiresApiKey: true
  },
  anthropic: { name: "Anthropic", defaultBaseUrl: "https://api.anthropic.com/v1", requiresApiKey: true },
  gemini: { name: "Google Gemini", defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta", requiresApiKey: true },
  local: { name: "Local (OpenAI-compatible)", defaultBaseUrl: "http://127.0.0.1:11434/v1", requiresApiKey: false }
};

function endpoint(baseUrl, route) {
  return `${(baseUrl || "").replace(/\/+$/, "")}/${route.replace(/^\/+/, "")}`;
}

function responseError(providerId, response, body) {
  let detail = "";
  try {
    const parsed = JSON.parse(body);
    detail = parsed.error?.message || parsed.message || "";
  } catch {
    detail = body.slice(0, 500);
  }
  const suffix = detail ? `: ${detail}` : "";
  const authHint = providerId === "openrouter" && response.status === 401
    ? " Verify OPENROUTER_API_KEY is an active OpenRouter key and restart Orbit after editing the repository-root .env."
    : "";
  return Object.assign(new Error(`${providerId} returned HTTP ${response.status}${suffix}${authHint}`), { code: "PROVIDER_HTTP_ERROR" });
}

async function* readSSE(response, providerId) {
  if (!response.body) {
    throw Object.assign(new Error(`${providerId} returned no streaming response body.`), { code: "INVALID_PROVIDER_RESPONSE" });
  }
  const decoder = new TextDecoder();
  let buffer = "";
  let dataLines = [];
  const consumeLine = (line) => {
    if (line === "") {
      if (dataLines.length === 0) return null;
      const data = dataLines.join("\n");
      dataLines = [];
      return data;
    }
    if (line.startsWith(":")) return null;
    const separator = line.indexOf(":");
    const field = separator < 0 ? line : line.slice(0, separator);
    if (field !== "data") return null;
    let value = separator < 0 ? "" : line.slice(separator + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    dataLines.push(value);
    return null;
  };
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      let line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + 1);
      if (line.endsWith("\r")) line = line.slice(0, -1);
      const data = consumeLine(line);
      if (data !== null) yield data;
    }
  }
  buffer += decoder.decode();
  if (buffer) {
    if (buffer.endsWith("\r")) buffer = buffer.slice(0, -1);
    const data = consumeLine(buffer);
    if (data !== null) yield data;
  }
  const lastData = consumeLine("");
  if (lastData !== null) yield lastData;
}

async function checkedJson(response, providerId) {
  const body = await response.text();
  if (!response.ok) throw responseError(providerId, response, body);
  try {
    return JSON.parse(body);
  } catch {
    throw Object.assign(new Error(`${providerId} returned invalid JSON.`), { code: "INVALID_PROVIDER_RESPONSE" });
  }
}

function openAICompatibleMessage(message) {
    if (typeof message.content === "string") return message;
    if (!Array.isArray(message.content)) return message;
    return {
      role: message.role,
      content: message.content.map((part) => {
        if (part?.type === "image") {
          return { type: "image_url", image_url: { url: part.dataUrl } };
        }
        if (typeof part?.text === "string") return { type: "text", text: part.text };
        return part;
      })
    };
}

function anthropicMessage(message) {
    if (typeof message.content === "string") return { role: message.role, content: message.content };
    if (!Array.isArray(message.content)) return { role: message.role, content: "" };
    return {
      role: message.role,
      content: message.content.map((part) => {
        if (part?.type === "image" && typeof part.dataUrl === "string") {
          const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(part.dataUrl);
          if (match) {
            return {
              type: "image",
              source: { type: "base64", media_type: match[1], data: match[2] }
            };
          }
        }
        if (typeof part?.text === "string") return { type: "text", text: part.text };
        return { type: "text", text: "" };
      })
    };
}

function geminiMessage(message) {
    if (typeof message.content === "string") {
      return {
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }]
      };
    }
    if (!Array.isArray(message.content)) {
      return { role: message.role === "assistant" ? "model" : "user", parts: [] };
    }
    return {
      role: message.role === "assistant" ? "model" : "user",
      parts: message.content.flatMap((part) => {
        if (part?.type === "image" && typeof part.dataUrl === "string") {
          const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(part.dataUrl);
          if (match) return [{ inlineData: { mimeType: match[1], data: match[2] } }];
        }
        if (typeof part?.text === "string") return [{ text: part.text }];
        return [];
      })
    };
}

function assertLocalUrl(baseUrl) {
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw Object.assign(new Error("Enter a valid local model server URL."), { code: "INVALID_CONFIGURATION" });
  }
  if (
    !["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname) ||
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password
  ) {
    throw Object.assign(new Error("Local model URLs must use localhost or a loopback address, without embedded credentials."), {
      code: "INVALID_CONFIGURATION"
    });
  }
}

function makeOpenAICompatibleProvider({
  id,
  name,
  defaultBaseUrl,
  defaultModel,
  defaultModelLabel,
  allowedModels,
  apiKeyEnvVar,
  requiresApiKey,
  fetchImpl
}) {
  return {
    id,
    name,
    defaultBaseUrl,
    ...(defaultModel ? { defaultModel } : {}),
    ...(defaultModelLabel ? { defaultModelLabel } : {}),
    ...(allowedModels ? { allowedModels } : {}),
    ...(apiKeyEnvVar ? { apiKeyEnvVar } : {}),
    requiresApiKey,
    async listModels({ apiKey, baseUrl = defaultBaseUrl, signal }) {
      if (id === "local") assertLocalUrl(baseUrl);
      const headers = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const response = await fetchImpl(endpoint(baseUrl, "models"), { headers, signal });
      const result = await checkedJson(response, id);
      if (!Array.isArray(result.data)) {
        throw Object.assign(new Error(`${name} returned a model list in an unsupported format.`), { code: "INVALID_PROVIDER_RESPONSE" });
      }
      const availableModels = result.data
        .filter((model) => model && typeof model.id === "string")
        .map((model) => ({ id: model.id, name: typeof model.name === "string" ? model.name : model.id }));
      return allowedModels
        ? availableModels.filter((model) => allowedModels.some(({ id: allowedId }) => model.id === allowedId))
        : availableModels;
    },
    async *stream({ model, apiKey, baseUrl = defaultBaseUrl, messages, signal }) {
      if (id === "local") assertLocalUrl(baseUrl);
      const headers = { "Content-Type": "application/json" };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const response = await fetchImpl(endpoint(baseUrl, "chat/completions"), {
        method: "POST",
        headers,
        signal,
        body: JSON.stringify({
          model,
          messages: messages.map(openAICompatibleMessage),
          stream: true,
          ...(id === "local" ? {} : { stream_options: { include_usage: true } })
        })
      });
      if (!response.ok) throw responseError(id, response, await response.text());
      for await (const data of readSSE(response, id)) {
        if (data === "[DONE]") continue;
        let chunk;
        try {
          chunk = JSON.parse(data);
        } catch {
          throw Object.assign(new Error(`${name} returned invalid streaming data.`), { code: "INVALID_PROVIDER_RESPONSE" });
        }
        if (chunk.error) {
          throw Object.assign(new Error(chunk.error.message || `${name} reported a streaming error.`), {
            code: "PROVIDER_ERROR"
          });
        }
        const text = chunk.choices?.[0]?.delta?.content;
        if (typeof text === "string" && text) yield { type: "delta", text };
        const usage = chunk.usage;
        if (usage && Number.isSafeInteger(usage.prompt_tokens) && Number.isSafeInteger(usage.completion_tokens)) {
          yield { type: "usage", inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens };
        }
      }
      yield { type: "done" };
    }
  };
}

function createBuiltinProviders({ fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("A fetch implementation is required.");
  const openai = makeOpenAICompatibleProvider({ id: "openai", ...PROVIDER_DEFAULTS.openai, fetchImpl });
  const openrouter = makeOpenAICompatibleProvider({ id: "openrouter", ...PROVIDER_DEFAULTS.openrouter, fetchImpl });
  const local = makeOpenAICompatibleProvider({ id: "local", ...PROVIDER_DEFAULTS.local, fetchImpl });
  const anthropic = {
    id: "anthropic",
    ...PROVIDER_DEFAULTS.anthropic,
    async listModels({ apiKey, baseUrl = PROVIDER_DEFAULTS.anthropic.defaultBaseUrl, signal }) {
      const response = await fetchImpl(endpoint(baseUrl, "models?limit=100"), {
        headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        signal
      });
      const result = await checkedJson(response, "anthropic");
      if (!Array.isArray(result.data)) {
        throw Object.assign(new Error("Anthropic returned a model list in an unsupported format."), { code: "INVALID_PROVIDER_RESPONSE" });
      }
      return result.data
        .filter((model) => model && typeof model.id === "string")
        .map((model) => ({ id: model.id, name: model.display_name || model.id }));
    },
    async *stream({ model, apiKey, baseUrl = PROVIDER_DEFAULTS.anthropic.defaultBaseUrl, messages, signal }) {
      const systemMessage = messages.find((message) => message.role === "system");
      const anthropicMessages = messages
        .filter((message) => message.role !== "system")
        .map(anthropicMessage);
      const response = await fetchImpl(endpoint(baseUrl, "messages"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01"
        },
        signal,
        body: JSON.stringify({
          model,
          max_tokens: 2048,
          stream: true,
          messages: anthropicMessages,
          ...(typeof systemMessage?.content === "string" ? { system: systemMessage.content } : {})
        })
      });
      if (!response.ok) throw responseError("anthropic", response, await response.text());
      let inputTokens;
      let outputTokens;
      for await (const data of readSSE(response, "anthropic")) {
        let event;
        try {
          event = JSON.parse(data);
        } catch {
          throw Object.assign(new Error("Anthropic returned invalid streaming data."), { code: "INVALID_PROVIDER_RESPONSE" });
        }
        if (event.type === "message_start" && Number.isSafeInteger(event.message?.usage?.input_tokens)) {
          inputTokens = event.message.usage.input_tokens;
        } else if (event.type === "content_block_delta" && event.delta?.type === "text_delta" && typeof event.delta.text === "string") {
          yield { type: "delta", text: event.delta.text };
        } else if (event.type === "message_delta" && Number.isSafeInteger(event.usage?.output_tokens)) {
          outputTokens = event.usage.output_tokens;
        } else if (event.type === "error") {
          throw Object.assign(new Error(event.error?.message || "Anthropic reported a streaming error."), { code: "PROVIDER_ERROR" });
        }
      }
      if (Number.isSafeInteger(inputTokens) && Number.isSafeInteger(outputTokens)) {
        yield { type: "usage", inputTokens, outputTokens };
      }
      yield { type: "done" };
    }
  };
  const gemini = {
    id: "gemini",
    ...PROVIDER_DEFAULTS.gemini,
    async listModels({ apiKey, baseUrl = PROVIDER_DEFAULTS.gemini.defaultBaseUrl, signal }) {
      const response = await fetchImpl(endpoint(baseUrl, "models?pageSize=1000"), {
        headers: { "x-goog-api-key": apiKey },
        signal
      });
      const result = await checkedJson(response, "gemini");
      if (!Array.isArray(result.models)) {
        throw Object.assign(new Error("Google Gemini returned a model list in an unsupported format."), { code: "INVALID_PROVIDER_RESPONSE" });
      }
      return result.models
        .filter((model) => model && typeof model.name === "string" && model.supportedGenerationMethods?.includes("generateContent"))
        .map((model) => {
          const id = model.name.replace(/^models\//, "");
          return { id, name: model.displayName || id };
        });
    },
    async *stream({ model, apiKey, baseUrl = PROVIDER_DEFAULTS.gemini.defaultBaseUrl, messages, signal }) {
      const url = new URL(endpoint(baseUrl, `models/${encodeURIComponent(model)}:streamGenerateContent`));
      url.searchParams.set("alt", "sse");
      const systemMessage = messages.find((message) => message.role === "system");
      const contents = messages
        .filter((message) => message.role !== "system")
        .map(geminiMessage);
      const response = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        signal,
        body: JSON.stringify({
          contents,
          ...(typeof systemMessage?.content === "string"
            ? { systemInstruction: { parts: [{ text: systemMessage.content }] } }
            : {})
        })
      });
      if (!response.ok) throw responseError("gemini", response, await response.text());
      let usage;
      for await (const data of readSSE(response, "gemini")) {
        let chunk;
        try {
          chunk = JSON.parse(data);
        } catch {
          throw Object.assign(new Error("Google Gemini returned invalid streaming data."), { code: "INVALID_PROVIDER_RESPONSE" });
        }
        if (chunk.error) {
          throw Object.assign(new Error(chunk.error.message || "Google Gemini reported a streaming error."), {
            code: "PROVIDER_ERROR"
          });
        }
        for (const candidate of chunk.candidates || []) {
          for (const part of candidate.content?.parts || []) {
            if (typeof part.text === "string" && part.text) yield { type: "delta", text: part.text };
          }
        }
        const metadata = chunk.usageMetadata;
        if (
          Number.isSafeInteger(metadata?.promptTokenCount) &&
          Number.isSafeInteger(metadata?.candidatesTokenCount)
        ) {
          usage = { inputTokens: metadata.promptTokenCount, outputTokens: metadata.candidatesTokenCount };
        }
      }
      if (usage) yield { type: "usage", ...usage };
      yield { type: "done" };
    }
  };
  return [openai, openrouter, anthropic, gemini, local];
}

module.exports = { createBuiltinProviders, readSSE };
