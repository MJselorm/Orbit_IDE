import React, { useState } from 'react';
import { Copy } from 'lucide-react';
import { parseInline, parseMarkdown } from './markdown-parser.cjs';
import type { MarkdownBlock } from './markdown-parser.cjs';

interface MarkdownMessageProps {
  content: string;
  onCopyError: (message: string) => void;
}

function renderInline(content: string): React.ReactNode[] {
  return parseInline(content).map((token, index) => {
    if (token.type === 'text') return token.content;
    if (token.type === 'code') return <code key={index}>{token.content}</code>;
    if (token.type === 'strong') return <strong key={index}>{token.content}</strong>;
    if (token.type === 'em') return <em key={index}>{token.content}</em>;
    return <a key={index} href={token.href} target="_blank" rel="noopener noreferrer">{token.content}</a>;
  });
}

const CodeBlock: React.FC<{ language: string; content: string; onCopyError: (message: string) => void }> = ({
  language,
  content,
  onCopyError
}) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch (error) {
      onCopyError(error instanceof Error ? error.message : 'Unable to copy the code block.');
    }
  };
  return (
    <div className="ai-code-block">
      <div className="ai-code-toolbar">
        <span>{language || 'code'}</span>
        <button type="button" onClick={() => void copy()} aria-label="Copy code block"><Copy size={12} />{copied ? 'Copied' : 'Copy'}</button>
      </div>
      <pre><code>{content}</code></pre>
    </div>
  );
};

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({ content, onCopyError }) => (
  <div className="ai-markdown">
    {parseMarkdown(content).map((block: MarkdownBlock, index: number) => {
      if (block.type === 'code') {
        return <CodeBlock key={index} language={block.language} content={block.content} onCopyError={onCopyError} />;
      }
      if (block.type === 'heading') {
        return React.createElement(`h${block.level}`, { key: index }, renderInline(block.content));
      }
      if (block.type === 'list') {
        const List = block.ordered ? 'ol' : 'ul';
        return <List key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>)}</List>;
      }
      if (block.type === 'quote') {
        return <blockquote key={index}>{block.content.split('\n').map((line, lineIndex) => <p key={lineIndex}>{renderInline(line)}</p>)}</blockquote>;
      }
      if (block.type === 'rule') return <hr key={index} />;
      return <p key={index}>{renderInline(block.content)}</p>;
    })}
  </div>
);
