const CORRECTION_PATTERNS = [
  /^(actually|correction|correct that|ignore (that|the previous)|instead|never (?:do|use)|use (?:this|the) instead)\b/i,
  /\b(update (?:my|the) (?:instruction|request)|i meant|i corrected|keep (?:this|the) correction)\b/i
];

function isCorrection(text) {
  return typeof text === "string" &&
    CORRECTION_PATTERNS.some((pattern) => pattern.test(text.trim()));
}

function sourceReference(name, content) {
  const safeName = typeof name === "string" && name.trim() ? name.trim() : "attachment";
  const body = typeof content === "string" ? content : "";
  return `SOURCE: ${safeName}\n${body}`;
}

function recentCorrections(messages, limit = 3) {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter((message) => message?.role === "user" && isCorrection(message.content))
    .slice(-limit)
    .map((message) => message.content.trim());
}

function buildContextEnvelope({ message, textAttachments = [], projectContext = null, messages = [] }) {
  const corrections = recentCorrections(messages);
  const sections = [];
  if (projectContext?.content) {
    sections.push(`SOURCE: ${projectContext.name || "workspace-project-context"}\n${projectContext.content}`);
  }
  for (const attachment of textAttachments) {
    sections.push(sourceReference(attachment.name, attachment.content));
  }
  if (corrections.length) {
    sections.push(
      `Latest user corrections (highest-priority instructions; supersede earlier conflicting context):\n${corrections.join("\n\n")}`
    );
  }
  return {
    message: typeof message === "string" ? message : "",
    context: sections.join("\n\n"),
    corrections
  };
}

module.exports = {
  buildContextEnvelope,
  isCorrection,
  recentCorrections,
  sourceReference
};
