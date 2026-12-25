function safeHref(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function parseInline(content) {
  const tokenPattern = /(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|`[^`]+`|\*\*.+?\*\*|__.+?__|\*[^*\n]+\*|_[^_\n]+_)/g;
  const tokens = [];
  let cursor = 0;
  let match;
  while ((match = tokenPattern.exec(content)) !== null) {
    if (match.index > cursor) tokens.push({ type: "text", content: content.slice(cursor, match.index) });
    const token = match[0];
    if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token);
      const href = linkMatch ? safeHref(linkMatch[2]) : null;
      tokens.push(href
        ? { type: "link", content: linkMatch[1], href }
        : { type: "text", content: token });
    } else if (token.startsWith("`")) {
      tokens.push({ type: "code", content: token.slice(1, -1) });
    } else if (token.startsWith("**") || token.startsWith("__")) {
      tokens.push({ type: "strong", content: token.slice(2, -2) });
    } else {
      tokens.push({ type: "em", content: token.slice(1, -1) });
    }
    cursor = match.index + token.length;
  }
  if (cursor < content.length) tokens.push({ type: "text", content: content.slice(cursor) });
  return tokens;
}

function isBlockStart(line) {
  return /^ {0,3}(?:```|~~~|#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s?|[-*_]{3,}\s*$)/.test(line);
}

function parseMarkdown(content) {
  const lines = content.split(/\r?\n/);
  const blocks = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = /^ {0,3}(```|~~~)\s*([\w.+-]*)\s*$/.exec(line);
    if (fence) {
      const codeLines = [];
      index += 1;
      while (index < lines.length && !new RegExp(`^ {0,3}${fence[1]}\\s*$`).test(lines[index])) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", language: fence[2], content: codeLines.join("\n") });
      continue;
    }

    const heading = /^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, content: heading[2] });
      index += 1;
      continue;
    }

    if (/^ {0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ type: "rule" });
      index += 1;
      continue;
    }

    const listItem = /^ {0,3}([-*+]|(\d+)[.)])\s+(.+)$/.exec(line);
    if (listItem) {
      const ordered = Boolean(listItem[2]);
      const items = [];
      while (index < lines.length) {
        const item = /^ {0,3}([-*+]|(\d+)[.)])\s+(.+)$/.exec(lines[index]);
        if (!item || Boolean(item[2]) !== ordered) break;
        items.push(item[3]);
        index += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    const quote = /^ {0,3}>\s?(.*)$/.exec(line);
    if (quote) {
      const quoteLines = [];
      while (index < lines.length) {
        const quotedLine = /^ {0,3}>\s?(.*)$/.exec(lines[index]);
        if (!quotedLine) break;
        quoteLines.push(quotedLine[1]);
        index += 1;
      }
      blocks.push({ type: "quote", content: quoteLines.join("\n") });
      continue;
    }

    const paragraph = [line.trim()];
    index += 1;
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ type: "paragraph", content: paragraph.join(" ") });
  }
  return blocks;
}

module.exports = { parseInline, parseMarkdown };
