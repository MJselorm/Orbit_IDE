const CODING_MODES = new Set(["ask", "explain", "generate", "fix", "refactor", "create", "modify"]);
const WORKFLOWS = new Set([
  "explore", "plan", "requirements", "implement",
  "investigate", "test", "review", "document"
]);

function hasAny(prompt, patterns) {
  return patterns.some((pattern) => pattern.test(prompt));
}

function classifyIntent({
  prompt,
  hasWorkspace = false,
  hasSelectedCode = false,
  attachmentKinds = []
} = {}) {
  if (typeof prompt !== "string") {
    throw new TypeError("A prompt is required.");
  }
  const text = prompt.trim();
  const normalized = text.toLowerCase();

  const needsExternalTool = hasAny(normalized, [
    /\b(run|execute|test|build|compile|install|deploy|push|pull|commit|npm|pnpm|yarn|pytest)\b/,
    /\bterminal|command line|shell command\b/
  ]);
  const isCreation = hasAny(normalized, [
    /\b(create|build|make|design)\b.{0,80}\b(website|web site|webpage|web page|landing page)\b/,
    /\b(create|add|new)\b.*\b(file|folder|component|module|class|function|project|document|page|endpoint)\b/,
    /\b(create|add|generate)\b.*\b(boilerplate|scaffold|template)\b/
  ]);
  const isModification = hasAny(normalized, [
    /\b(modify|edit|change|update|fix|refactor|rename|remove|delete|apply)\b/,
    /\bmake\b.*\b(change|edit|update|fix)\b/
  ]);
  const isGeneration = hasAny(normalized, [
    /\b(generate|write|draft|produce|implement|add)\b/,
  ]) && !isModification && !isCreation;
  const isExplanation = hasAny(normalized, [
    /\b(explain|describe|why|how does|what does|walk me through|teach me|analyz|review|diagnos)\b/
  ]) && !needsExternalTool;
  const isInvestigation = hasAny(normalized, [
    /\b(error|bug|exception|crash|fail(?:s|ures|ure)?|broken|stack trace|traceback|debug)\b/
  ]);

  let intent = "answer";
  let suggestedCodingMode = "ask";
  let suggestedWorkflow = "plan";
  let target = "chat";

  if (isCreation) {
    intent = "create";
    suggestedCodingMode = "create";
    suggestedWorkflow = "implement";
  } else if (isModification) {
    intent = needsExternalTool ? "implement" : "modify";
    suggestedCodingMode = needsExternalTool ? "fix" : "modify";
    suggestedWorkflow = isInvestigation ? "investigate" : "implement";
  } else if (isGeneration) {
    intent = "generate";
    suggestedCodingMode = "generate";
    suggestedWorkflow = "implement";
  } else if (isInvestigation) {
    intent = "investigate";
    suggestedCodingMode = "fix";
    suggestedWorkflow = "investigate";
  } else if (isExplanation) {
    intent = "analyze";
    suggestedCodingMode = hasSelectedCode ? "explain" : "ask";
    suggestedWorkflow = hasSelectedCode ? "review" : "explore";
  } else if (hasAny(normalized, [/\b(analyze|analyse|inspect|understand|summarize|summarise)\b/])) {
    intent = "analyze";
    suggestedCodingMode = "ask";
    suggestedWorkflow = "explore";
  } else if (hasAny(normalized, [/\b(requirements|acceptance criteria|plan|steps|approach)\b/])) {
    intent = "plan";
    suggestedCodingMode = "ask";
    suggestedWorkflow = "plan";
  } else if (hasAny(normalized, [/\b(document|documentation|readme|comment|comments)\b/])) {
    intent = "document";
    suggestedCodingMode = "ask";
    suggestedWorkflow = "document";
  }

  if (
    needsExternalTool ||
    (hasWorkspace && ["create", "modify", "implement", "generate", "investigate"].includes(intent))
  ) target = "agents";

  const needsWorkspace = hasWorkspace
    ? ["create", "modify", "implement", "generate", "investigate", "analyze"].includes(intent) &&
      (isCreation || isModification || isGeneration || isInvestigation ||
       hasAny(normalized, [/\b(workspace|project|file|folder|repository|codebase|branch|commit)\b/]))
    : false;

  const visualAttachment = attachmentKinds.some((kind) =>
    ["image/png", "image/jpeg", "image/webp"].includes(kind)
  );
  const ambiguous = (
    text.length > 0 &&
    text.length < 24 &&
    hasAny(normalized, [
      /^(help|fix it|change it|update it|make it better|do it|implement this|modify this|create something)$/,
      /^(please )?(help|fix|change|update|implement|modify)$/
    ]) &&
    !hasSelectedCode &&
    !visualAttachment &&
    !needsWorkspace
  );

  if (!CODING_MODES.has(suggestedCodingMode)) suggestedCodingMode = "ask";
  if (!WORKFLOWS.has(suggestedWorkflow)) suggestedWorkflow = "plan";

  return {
    intent,
    target,
    suggestedCodingMode,
    suggestedWorkflow,
    needsWorkspace,
    needsExternalTool,
    ambiguous,
    clarification: ambiguous
      ? "What should I change or analyze, and should it apply to a file or the whole workspace?"
      : null
  };
}

function resolveWorkflow(suggestedWorkflow, selectedWorkflow = "auto") {
  if (!WORKFLOWS.has(suggestedWorkflow)) {
    throw new TypeError("A valid suggested workflow is required.");
  }
  if (selectedWorkflow === "auto") return suggestedWorkflow;
  if (!WORKFLOWS.has(selectedWorkflow)) {
    throw new TypeError("A valid selected workflow is required.");
  }
  return selectedWorkflow;
}

module.exports = { classifyIntent, resolveWorkflow };
