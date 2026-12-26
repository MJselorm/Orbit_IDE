import React, { useEffect, useRef, useState } from 'react';
import * as monaco from 'monaco-editor';
import { ArrowDown, ArrowUp, Code2, FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { MarkdownMessage } from './MarkdownMessage';
import { ensureMonacoSetup } from '../monaco/setupMonaco';
import type { WorkspaceFile } from '../types/ide';

type NotebookCell = Record<string, unknown> & { cell_type: string };
type NotebookDocument = Record<string, unknown> & { cells: NotebookCell[] };

interface NotebookEditorViewProps {
  file: WorkspaceFile;
  theme: 'dark' | 'light';
  onContentChange: (path: string, value: string) => void;
  onFocus: () => void;
}

function sourceText(source: unknown): string {
  if (Array.isArray(source)) return source.map((part) => String(part)).join('');
  return typeof source === 'string' ? source : '';
}

function sourceValue(value: string, previous: unknown): string | string[] {
  if (typeof previous === 'string') return value;
  return value.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

function parseNotebook(value: string): NotebookDocument {
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { cells?: unknown }).cells)) {
    throw new Error('The JSON document does not contain a notebook cells array.');
  }
  const cells = (parsed as { cells: unknown[] }).cells;
  if (!cells.every((cell) => cell && typeof cell === 'object' && !Array.isArray(cell) && typeof (cell as { cell_type?: unknown }).cell_type === 'string')) {
    throw new Error('One or more notebook cells are missing a valid cell type.');
  }
  return parsed as NotebookDocument;
}

function NotebookCodeEditor({
  source,
  language,
  theme,
  onChange
}: {
  source: string;
  language: string;
  theme: 'dark' | 'light';
  onChange: (value: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    ensureMonacoSetup();
    const editor = monaco.editor.create(host, {
      value: source,
      language,
      theme: theme === 'dark' ? 'orbit-dark' : 'orbit-light',
      fontFamily: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace",
      fontSize: 13,
      lineHeight: 21,
      minimap: { enabled: false },
      glyphMargin: false,
      lineNumbers: 'on',
      scrollBeyondLastLine: false,
      automaticLayout: true,
      padding: { top: 8, bottom: 8 },
      overviewRulerLanes: 0,
      scrollbar: { vertical: 'hidden', horizontal: 'auto', alwaysConsumeMouseWheel: false }
    });
    editorRef.current = editor;
    const changeSub = editor.onDidChangeModelContent(() => onChangeRef.current(editor.getValue()));
    const resizeObserver = new ResizeObserver(() => editor.layout());
    resizeObserver.observe(host);
    return () => {
      resizeObserver.disconnect();
      changeSub.dispose();
      editor.dispose();
      editorRef.current = null;
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (editor.getValue() !== source) editor.setValue(source);
    const model = editor.getModel();
    if (model && model.getLanguageId() !== language) monaco.editor.setModelLanguage(model, language);
  }, [language, source]);

  useEffect(() => {
    monaco.editor.setTheme(theme === 'dark' ? 'orbit-dark' : 'orbit-light');
  }, [theme]);

  return <div ref={hostRef} className="notebook-code-editor" style={{ height: `${Math.max(42, source.split('\n').length * 21 + 16)}px` }} />;
}

function outputText(value: unknown): string {
  if (Array.isArray(value)) return value.map((part) => String(part)).join('');
  return typeof value === 'string' ? value : '';
}

const NotebookOutput: React.FC<{ output: unknown }> = ({ output }) => {
  if (!output || typeof output !== 'object') return null;
  const item = output as Record<string, unknown>;
  const data = item.data && typeof item.data === 'object' ? item.data as Record<string, unknown> : {};
  if (typeof data['image/png'] === 'string') {
    return <img className="notebook-output-image" src={`data:image/png;base64,${data['image/png']}`} alt="Notebook output" />;
  }
  if (data['text/plain'] !== undefined) {
    return <pre className="notebook-output-text">{outputText(data['text/plain'])}</pre>;
  }
  if (item.text !== undefined) return <pre className="notebook-output-text">{outputText(item.text)}</pre>;
  if (item.ename || item.evalue || item.traceback) {
    const traceback = Array.isArray(item.traceback) ? item.traceback.map(String).join('\n') : '';
    return <pre className="notebook-output-text notebook-output-error">{[item.ename, item.evalue, traceback].filter(Boolean).join('\n')}</pre>;
  }
  return null;
};

export const NotebookEditorView: React.FC<NotebookEditorViewProps> = ({ file, theme, onContentChange, onFocus }) => {
  const [editingMarkdown, setEditingMarkdown] = useState<Record<string, boolean>>({});
  let notebook: NotebookDocument | undefined;
  let parseError = '';
  try {
    notebook = parseNotebook(file.content);
  } catch (error) {
    parseError = error instanceof Error ? error.message : 'Unable to parse this notebook.';
  }

  const updateNotebook = (next: NotebookDocument) => {
    onContentChange(file.path, JSON.stringify(next, null, 2));
  };
  const updateCell = (index: number, patch: Partial<NotebookCell>) => {
    if (!notebook) return;
    const cells = notebook.cells.map((cell, cellIndex) => cellIndex === index ? { ...cell, ...patch } : cell);
    updateNotebook({ ...notebook, cells });
  };
  const addCell = (cellType: 'code' | 'markdown') => {
    if (!notebook) return;
    const id = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10);
    const cell: NotebookCell = cellType === 'code'
      ? { id, cell_type: 'code', execution_count: null, metadata: {}, outputs: [], source: [''] }
      : { id, cell_type: 'markdown', metadata: {}, source: [''] };
    updateNotebook({ ...notebook, cells: [...notebook.cells, cell] });
    if (cellType === 'markdown') setEditingMarkdown((previous) => ({ ...previous, [id]: true }));
  };
  const moveCell = (index: number, direction: -1 | 1) => {
    if (!notebook) return;
    const target = index + direction;
    if (target < 0 || target >= notebook.cells.length) return;
    const cells = [...notebook.cells];
    [cells[index], cells[target]] = [cells[target], cells[index]];
    updateNotebook({ ...notebook, cells });
  };

  if (!notebook) {
    return (
      <div className="notebook-invalid" onFocusCapture={onFocus}>
        <div className="notebook-invalid-message">Notebook JSON needs repair: {parseError}</div>
        <textarea aria-label="Repair notebook JSON" spellCheck={false} value={file.content} onChange={(event) => onContentChange(file.path, event.target.value)} />
      </div>
    );
  }

  const metadata = notebook.metadata && typeof notebook.metadata === 'object' ? notebook.metadata as Record<string, unknown> : {};
  const languageInfo = metadata.language_info && typeof metadata.language_info === 'object'
    ? metadata.language_info as Record<string, unknown>
    : {};
  const language = typeof languageInfo.name === 'string' ? languageInfo.name : 'python';
  const monacoLanguages: Record<string, string> = {
    c: 'c', cpp: 'cpp', csharp: 'csharp', go: 'go', java: 'java', javascript: 'javascript',
    julia: 'julia', markdown: 'markdown', python: 'python', python3: 'python', r: 'r', ruby: 'ruby',
    rust: 'rust', shell: 'shell', sql: 'sql', typescript: 'typescript'
  };
  const monacoLanguage = monacoLanguages[language.toLowerCase()] ?? 'plaintext';

  return (
    <div className="notebook-view" onFocusCapture={onFocus}>
      <div className="notebook-toolbar">
        <span>{notebook.cells.length} {notebook.cells.length === 1 ? 'cell' : 'cells'}</span>
        <div className="notebook-toolbar-actions">
          <button type="button" title="Add code cell" aria-label="Add code cell" onClick={() => addCell('code')}><Plus size={14} /><Code2 size={14} /></button>
          <button type="button" title="Add Markdown cell" aria-label="Add Markdown cell" onClick={() => addCell('markdown')}><Plus size={14} /><FileText size={14} /></button>
        </div>
      </div>
      <div className="notebook-cells">
        {notebook.cells.map((cell, index) => {
          const id = typeof cell.id === 'string' ? cell.id : String(index);
          const source = sourceText(cell.source);
          const isMarkdown = cell.cell_type === 'markdown';
          const editing = Boolean(editingMarkdown[id]);
          const outputs = Array.isArray(cell.outputs) ? cell.outputs : [];
          const execution = typeof cell.execution_count === 'number' ? cell.execution_count : null;
          return (
            <section className={`notebook-cell ${isMarkdown ? 'notebook-markdown-cell' : ''}`} key={id}>
              <div className="notebook-prompt">{isMarkdown ? 'Markdown' : `In [${execution ?? ' '}]`}</div>
              <div className="notebook-cell-body">
                <div className="notebook-cell-actions">
                  {isMarkdown && !editing && <button type="button" title="Edit Markdown" aria-label="Edit Markdown" onClick={() => setEditingMarkdown((previous) => ({ ...previous, [id]: true }))}><Pencil size={13} /></button>}
                  {isMarkdown && editing && <button type="button" title="Finish editing" aria-label="Finish editing" onClick={() => setEditingMarkdown((previous) => ({ ...previous, [id]: false }))}>Done</button>}
                  <button type="button" title="Move cell up" aria-label="Move cell up" disabled={index === 0} onClick={() => moveCell(index, -1)}><ArrowUp size={13} /></button>
                  <button type="button" title="Move cell down" aria-label="Move cell down" disabled={index === notebook!.cells.length - 1} onClick={() => moveCell(index, 1)}><ArrowDown size={13} /></button>
                  <button type="button" title="Delete cell" aria-label="Delete cell" onClick={() => updateNotebook({ ...notebook!, cells: notebook!.cells.filter((_, cellIndex) => cellIndex !== index) })}><Trash2 size={13} /></button>
                </div>
                {isMarkdown ? (
                  editing ? (
                    <textarea
                      className="notebook-markdown-editor"
                      aria-label={`Markdown cell ${index + 1}`}
                      value={source}
                      onChange={(event) => updateCell(index, { source: sourceValue(event.target.value, cell.source) })}
                    />
                  ) : (
                    <div className="notebook-markdown-preview">
                      <MarkdownMessage content={source} onCopyError={() => undefined} />
                      {!source && <span className="notebook-empty-cell">Empty Markdown cell</span>}
                    </div>
                  )
                ) : (
                  <NotebookCodeEditor
                    source={source}
                    language={monacoLanguage}
                    theme={theme}
                    onChange={(value) => updateCell(index, { source: sourceValue(value, cell.source) })}
                  />
                )}
                {outputs.length > 0 && (
                  <div className="notebook-outputs">
                    {outputs.map((output, outputIndex) => <NotebookOutput key={outputIndex} output={output} />)}
                  </div>
                )}
              </div>
            </section>
          );
        })}
        {notebook.cells.length === 0 && <div className="notebook-empty">This notebook has no cells yet.</div>}
      </div>
    </div>
  );
};