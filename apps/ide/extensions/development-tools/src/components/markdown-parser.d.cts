export type InlineToken =
  | { type: "text"; content: string }
  | { type: "code"; content: string }
  | { type: "strong"; content: string }
  | { type: "em"; content: string }
  | { type: "link"; content: string; href: string };

export type MarkdownBlock =
  | { type: "code"; language: string; content: string }
  | { type: "heading"; level: number; content: string }
  | { type: "paragraph"; content: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; content: string }
  | { type: "rule" };

export function parseInline(content: string): InlineToken[];
export function parseMarkdown(content: string): MarkdownBlock[];
