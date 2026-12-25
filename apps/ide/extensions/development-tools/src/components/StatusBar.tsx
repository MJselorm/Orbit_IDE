import React from 'react';
import { RotateCw } from 'lucide-react';
import type { FileLanguage } from '../types/ide';
import type { OrbitLspLanguage, OrbitLspStatus } from '../types/bridge';

interface StatusBarProps {
  workspaceName: string;
  hasActiveFile: boolean;
  activeLine: number;
  activeColumn: number;
  tabSize: number;
  eol: 'LF' | 'CRLF';
  language?: FileLanguage;
  lspLanguage?: OrbitLspLanguage;
  lspStatus?: OrbitLspStatus;
  onRestartLanguageServer?: (language: OrbitLspLanguage) => void;
}

const LANGUAGE_LABELS: Record<FileLanguage, string> = {
  c: 'C',
  cpp: 'C++',
  css: 'CSS',
  go: 'Go',
  html: 'HTML',
  ini: 'INI',
  java: 'Java',
  javascript: 'JavaScript',
  javascriptreact: 'JavaScript React',
  json: 'JSON',
  markdown: 'Markdown',
  plaintext: 'Plain Text',
  python: 'Python',
  rust: 'Rust',
  shell: 'Shell',
  sql: 'SQL',
  typescript: 'TypeScript',
  typescriptreact: 'TypeScript React',
  xml: 'XML',
  yaml: 'YAML'
};

export const StatusBar: React.FC<StatusBarProps> = ({
  workspaceName,
  hasActiveFile,
  activeLine,
  activeColumn,
  tabSize,
  eol,
  language,
  lspLanguage,
  lspStatus,
  onRestartLanguageServer
}) => (
  <footer className="statusbar">
    <span className="status-btn">{workspaceName || 'No workspace'}</span>
    <span className="status-spacer" />
    {hasActiveFile && (
      <>
        <span className="status-btn">
          Ln {activeLine}, Col {activeColumn}
        </span>
        <span className="status-btn">Spaces: {tabSize}</span>
        <span className="status-btn">UTF-8</span>
        <span className="status-btn">{eol}</span>
        <span className="status-btn">{LANGUAGE_LABELS[language ?? 'plaintext']}</span>
        {lspLanguage && (
          <button
            type="button"
            className="status-btn"
            title={lspStatus?.message ?? `${lspLanguage} language server is stopped.`}
            aria-label={`Restart ${lspLanguage} language server`}
            disabled={lspStatus?.state === 'starting' || lspStatus?.state === 'stopping'}
            onClick={() => onRestartLanguageServer?.(lspLanguage)}
          >
            <RotateCw size={12} />
            {lspStatus?.state ?? 'stopped'}
          </button>
        )}
      </>
    )}
  </footer>
);
