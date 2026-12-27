import React, { useEffect, useRef, useState } from 'react';
import * as monaco from 'monaco-editor';
import { ArrowDown, ArrowUp, ClipboardCopy, ClipboardPaste, Code2, FileText, Keyboard, LoaderCircle, MoreHorizontal, Pencil, Play, Plus, Scissors, Trash2, Undo2, X } from 'lucide-react';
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
  onChange,
  onEditorReady
}: {
  source: string;
  language: string;
  theme: 'dark' | 'light';
  onChange: (value: string) => void;
  onEditorReady: (editor: monaco.editor.IStandaloneCodeEditor | null) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const onChangeRef = useRef(onChange);
  const onEditorReadyRef = useRef(onEditorReady);
  onChangeRef.current = onChange;
  onEditorReadyRef.current = onEditorReady;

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
    onEditorReadyRef.current(editor);
    const changeSub = editor.onDidChangeModelContent(() => onChangeRef.current(editor.getValue()));
    const resizeObserver = new ResizeObserver(() => editor.layout());
    resizeObserver.observe(host);
    return () => {
      resizeObserver.disconnect();
      changeSub.dispose();
      editor.dispose();
      editorRef.current = null;
      onEditorReadyRef.current(null);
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
  const [runningCell, setRunningCell] = useState<number | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [selectedCell, setSelectedCell] = useState(0);
  const [commandMode, setCommandMode] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [canUndoDelete, setCanUndoDelete] = useState(false);
  const [hasCellClipboard, setHasCellClipboard] = useState(false);
  const kernelIds = useRef(new Map<string, string>());
  const notebookRef = useRef<NotebookDocument | undefined>(undefined);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const cellRefs = useRef(new Map<number, HTMLElement>());
  const codeEditors = useRef(new Map<string, monaco.editor.IStandaloneCodeEditor>());
  const markdownEditors = useRef(new Map<string, HTMLTextAreaElement>());
  const runningCellRef = useRef<number | null>(null);
  const runningAllRef = useRef(false);
  const deletedCells = useRef<Array<{ index: number; cell: NotebookCell }>>([]);
  const cellClipboard = useRef<NotebookCell | null>(null);
  const lastDeleteKey = useRef({ time: 0, index: -1 });
  const pendingMarkdownFocus = useRef<string | null>(null);
  let notebook: NotebookDocument | undefined;
  let parseError = '';
  try {
    notebook = parseNotebook(file.content);
  } catch (error) {
    parseError = error instanceof Error ? error.message : 'Unable to parse this notebook.';
  }
  notebookRef.current = notebook;

  const updateNotebook = (next: NotebookDocument) => {
    const usedMetadataIds = new Set<string>();
    const notebookMetadata = next.metadata && typeof next.metadata === 'object' ? next.metadata as Record<string, unknown> : {};
    const languageInfo = notebookMetadata.language_info && typeof notebookMetadata.language_info === 'object'
      ? notebookMetadata.language_info as Record<string, unknown>
      : {};
    const defaultLanguage = typeof languageInfo.name === 'string' ? languageInfo.name : 'python';
    const cells = next.cells.map((cell, index) => {
      const metadata = cell.metadata && typeof cell.metadata === 'object' ? cell.metadata as Record<string, unknown> : {};
      let metadataId = typeof metadata.id === 'string' && metadata.id ? metadata.id : typeof cell.id === 'string' ? cell.id : `cell-${index}`;
      if (usedMetadataIds.has(metadataId)) metadataId = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10);
      usedMetadataIds.add(metadataId);
      return {
        ...cell,
        id: typeof cell.id === 'string' ? cell.id : metadataId,
        metadata: {
          ...metadata,
          id: metadataId,
          language: typeof metadata.language === 'string' ? metadata.language : cell.cell_type === 'markdown' ? 'markdown' : defaultLanguage
        }
      };
    });
    const normalized = { ...next, cells };
    notebookRef.current = normalized;
    onContentChange(file.path, JSON.stringify(normalized, null, 2));
  };
  const updateCell = (index: number, patch: Partial<NotebookCell>) => {
    const current = notebookRef.current;
    if (!current) return;
    const cells = current.cells.map((cell, cellIndex) => cellIndex === index ? { ...cell, ...patch } : cell);
    updateNotebook({ ...current, cells });
  };
  const focusCell = (index: number, asCommandMode = true) => {
    const cells = notebookRef.current?.cells ?? [];
    if (cells.length === 0) {
      setSelectedCell(0);
      setCommandMode(true);
      rootRef.current?.focus();
      return;
    }
    const target = Math.max(0, Math.min(index, cells.length - 1));
    setSelectedCell(target);
    setCommandMode(asCommandMode);
    requestAnimationFrame(() => {
      const element = cellRefs.current.get(target);
      element?.focus({ preventScroll: true });
      element?.scrollIntoView({ block: 'nearest' });
    });
  };
  const deleteCell = (index: number) => {
    const current = notebookRef.current;
    if (!current || runningCellRef.current !== null || runningAllRef.current || !current.cells[index]) return;
    deletedCells.current.push({ index, cell: current.cells[index] });
    setCanUndoDelete(true);
    updateNotebook({ ...current, cells: current.cells.filter((_, cellIndex) => cellIndex !== index) });
    focusCell(Math.min(index, current.cells.length - 2));
  };
  const undoDelete = () => {
    if (runningAllRef.current) return;
    const current = notebookRef.current;
    const deleted = deletedCells.current.pop();
    if (!current || !deleted) return;
    const cells = [...current.cells];
    const index = Math.max(0, Math.min(deleted.index, cells.length));
    cells.splice(index, 0, deleted.cell);
    setCanUndoDelete(deletedCells.current.length > 0);
    updateNotebook({ ...current, cells });
    focusCell(index);
  };
  const insertCell = (index: number, cellType: 'code' | 'markdown' = 'code') => {
    const current = notebookRef.current;
    if (!current || runningCellRef.current !== null || runningAllRef.current) return;
    const id = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10);
    const cell: NotebookCell = cellType === 'code'
      ? { id, cell_type: 'code', execution_count: null, metadata: { language: 'python' }, outputs: [], source: [''] }
      : { id, cell_type: 'markdown', metadata: { language: 'markdown' }, source: [''] };
    const cells = [...current.cells];
    const target = Math.max(0, Math.min(index, cells.length));
    cells.splice(target, 0, cell);
    updateNotebook({ ...current, cells });
    focusCell(target);
  };
  const addCell = (cellType: 'code' | 'markdown') => insertCell(notebookRef.current?.cells.length ?? 0, cellType);
  const copyCell = (index: number, cut = false) => {
    const current = notebookRef.current;
    const cell = current?.cells[index];
    if (!current || !cell) return;
    cellClipboard.current = JSON.parse(JSON.stringify(cell)) as NotebookCell;
    setHasCellClipboard(true);
    if (cut) deleteCell(index);
  };
  const pasteCellBelow = (index: number) => {
    if (!cellClipboard.current || runningCellRef.current !== null || runningAllRef.current) return;
    const copied = JSON.parse(JSON.stringify(cellClipboard.current)) as NotebookCell;
    const newId = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10);
    const metadata = copied.metadata && typeof copied.metadata === 'object' ? copied.metadata as Record<string, unknown> : {};
    const clone = { ...copied, id: newId, metadata: { ...metadata, id: newId }, ...(copied.cell_type === 'code' ? { execution_count: null, outputs: [] } : {}) };
    const next = notebookRef.current;
    if (!next) return;
    const cells = [...next.cells];
    const target = Math.max(0, Math.min(index + 1, cells.length));
    cells.splice(target, 0, clone);
    updateNotebook({ ...next, cells });
    focusCell(target);
  };
  const convertCell = (index: number, cellType: 'code' | 'markdown') => {
    const current = notebookRef.current;
    const cell = current?.cells[index];
    if (!current || !cell || cell.cell_type === cellType || runningCellRef.current !== null || runningAllRef.current) return;
    const metadata = cell.metadata && typeof cell.metadata === 'object' ? cell.metadata as Record<string, unknown> : {};
    const convertedBase = { ...cell };
    if (cellType === 'markdown') {
      delete convertedBase.execution_count;
      delete convertedBase.outputs;
    }
    const converted: NotebookCell = {
      ...convertedBase,
      cell_type: cellType,
      metadata: { ...metadata, language: cellType === 'code' ? 'python' : 'markdown' },
      ...(cellType === 'code' ? { execution_count: null, outputs: [] } : {})
    };
    updateNotebook({ ...current, cells: current.cells.map((item, cellIndex) => cellIndex === index ? converted : item) });
  };
  const enterEditMode = (index: number) => {
    const cell = notebookRef.current?.cells[index];
    if (!cell) return;
    setSelectedCell(index);
    setCommandMode(false);
    if (cell.cell_type === 'code') {
      const id = typeof cell.id === 'string' ? cell.id : String(index);
      codeEditors.current.get(id)?.focus();
    } else {
      const id = typeof cell.id === 'string' ? cell.id : String(index);
      pendingMarkdownFocus.current = id;
      setEditingMarkdown((previous) => ({ ...previous, [id]: true }));
    }
  };
  useEffect(() => {
    if (!pendingMarkdownFocus.current) return;
    markdownEditors.current.get(pendingMarkdownFocus.current)?.focus();
    pendingMarkdownFocus.current = null;
  }, [editingMarkdown, file.content]);
  const runCellWithAction = async (index: number, action: 'stay' | 'next' | 'insert-below') => {
    if (notebookRef.current?.cells[index]?.cell_type !== 'code' || runningCellRef.current !== null || runningAllRef.current) return;
    await executeCell(index);
    if (action === 'next') focusCell(index + 1);
    if (action === 'insert-below') insertCell(index + 1);
  };
  const executeCell = async (index: number) => {
    const current = notebookRef.current;
    const cell = current?.cells[index];
    if (!current || !cell || cell.cell_type !== 'code' || runningCellRef.current !== null) return;
    const source = sourceText(cell.source);
    const kernelId = kernelIds.current.get(file.path) ?? globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10);
    kernelIds.current.set(file.path, kernelId);
    runningCellRef.current = index;
    setRunningCell(index);
    updateCell(index, { outputs: [], execution_count: null });
    try {
      if (!window.orbitBridge) throw new Error('The notebook execution bridge is unavailable.');
      const result = await window.orbitBridge.runNotebookCell(file.path, kernelId, source);
      updateCell(index, { outputs: result.outputs as NotebookCell['outputs'], execution_count: result.executionCount });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Notebook cell execution failed.';
      updateCell(index, {
        outputs: [{ output_type: 'error', ename: 'ExecutionError', evalue: message, traceback: [message] }],
        execution_count: null
      });
    } finally {
      runningCellRef.current = null;
      setRunningCell(null);
    }
  };
  const runAllCells = async () => {
    const cells = notebookRef.current?.cells ?? [];
    if (runningCellRef.current !== null || runningAllRef.current) return;
    runningAllRef.current = true;
    setRunningAll(true);
    try {
      for (let index = 0; index < cells.length; index += 1) {
        if (cells[index].cell_type === 'code') await executeCell(index);
      }
    } finally {
      runningAllRef.current = false;
      setRunningAll(false);
    }
  };
  const moveCell = (index: number, direction: -1 | 1) => {
    const current = notebookRef.current;
    if (!current || runningCellRef.current !== null || runningAllRef.current) return;
    const target = index + direction;
    if (target < 0 || target >= current.cells.length) return;
    const cells = [...current.cells];
    [cells[index], cells[target]] = [cells[target], cells[index]];
    updateNotebook({ ...current, cells });
  };
  const handleNotebookFocus = (event: React.FocusEvent<HTMLDivElement>) => {
    onFocus();
    const target = event.target as HTMLElement;
    const cellElement = target.closest<HTMLElement>('[data-notebook-cell-index]');
    if (!cellElement) return;
    setSelectedCell(Number(cellElement.dataset.notebookCellIndex));
    setCommandMode(!target.closest('.notebook-code-editor, .notebook-markdown-editor'));
  };
  const handleNotebookKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (helpOpen && event.key !== 'Escape') return;
    const target = event.target as HTMLElement;
    const cellElement = target.closest<HTMLElement>('[data-notebook-cell-index]');
    const index = cellElement ? Number(cellElement.dataset.notebookCellIndex) : selectedCell;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (helpOpen) setHelpOpen(false);
      focusCell(index);
      return;
    }
    if (event.key === 'Enter' && commandMode && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      enterEditMode(index);
      return;
    }
    if (event.key === 'Enter' && event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      void runCellWithAction(index, 'next');
      return;
    }
    if (event.key === 'Enter' && event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      void runCellWithAction(index, 'stay');
      return;
    }
    if (event.key === 'Enter' && event.altKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();
      void runCellWithAction(index, 'insert-below');
      return;
    }
    if (!commandMode || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
    const key = event.key.toLowerCase();
    if (key === 'd') {
      event.preventDefault();
      const now = Date.now();
      if (now - lastDeleteKey.current.time < 700 && lastDeleteKey.current.index === index) {
        lastDeleteKey.current = { time: 0, index: -1 };
        deleteCell(index);
      } else lastDeleteKey.current = { time: now, index };
    } else if (key === 'a') {
      event.preventDefault();
      insertCell(index);
    } else if (key === 'b') {
      event.preventDefault();
      insertCell(index + 1);
    } else if (key === 'z') {
      event.preventDefault();
      undoDelete();
    } else if (key === 'm') {
      event.preventDefault();
      convertCell(index, 'markdown');
    } else if (key === 'y') {
      event.preventDefault();
      convertCell(index, 'code');
    } else if (key === 'c') {
      event.preventDefault();
      copyCell(index);
    } else if (key === 'x') {
      event.preventDefault();
      copyCell(index, true);
    } else if (key === 'v') {
      event.preventDefault();
      pasteCellBelow(index);
    } else if (key === 'j') {
      event.preventDefault();
      focusCell(index + 1);
    } else if (key === 'k') {
      event.preventDefault();
      focusCell(index - 1);
    } else if (key === 'h') {
      event.preventDefault();
      setHelpOpen(true);
    }
  };
  const closeCellMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.closest('details')?.removeAttribute('open');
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
    <div
      ref={rootRef}
      className={`notebook-view ${commandMode ? 'notebook-command-mode' : 'notebook-edit-mode'}`}
      onFocusCapture={handleNotebookFocus}
      onKeyDownCapture={handleNotebookKeyDown}
      onClickCapture={(event) => {
        const target = event.target as HTMLElement;
        const cellElement = target.closest<HTMLElement>('[data-notebook-cell-index]');
        if (cellElement) {
          setSelectedCell(Number(cellElement.dataset.notebookCellIndex));
          setCommandMode(!target.closest('.notebook-code-editor, .notebook-markdown-editor'));
        }
      }}
    >
      <div className="notebook-toolbar">
        <span>{notebook.cells.length} {notebook.cells.length === 1 ? 'cell' : 'cells'} <i>{commandMode ? `Command mode · Cell ${Math.min(selectedCell + 1, Math.max(1, notebook.cells.length))}` : 'Edit mode'}</i></span>
        <div className="notebook-toolbar-actions">
          <button type="button" title="Run all cells" aria-label="Run all cells" disabled={runningAll || runningCell !== null} onClick={() => void runAllCells()}>{runningAll ? <LoaderCircle size={14} className="ai-spin" /> : <Play size={14} />}<span>Run All</span></button>
          <button type="button" title="Add code cell" aria-label="Add code cell" disabled={runningAll || runningCell !== null} onClick={() => addCell('code')}><Plus size={14} /><Code2 size={14} /></button>
          <button type="button" title="Add Markdown cell" aria-label="Add Markdown cell" disabled={runningAll || runningCell !== null} onClick={() => addCell('markdown')}><Plus size={14} /><FileText size={14} /></button>
          <button type="button" title="Undo deleted cell (Z)" aria-label="Undo deleted cell" disabled={!canUndoDelete || runningAll} onClick={undoDelete}><Undo2 size={14} /></button>
          <button type="button" title="Keyboard shortcuts (H)" aria-label="Show keyboard shortcuts" onClick={() => setHelpOpen(true)}><Keyboard size={14} /></button>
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
            <section
              ref={(element) => { if (element) cellRefs.current.set(index, element); else cellRefs.current.delete(index); }}
              className={`notebook-cell ${isMarkdown ? 'notebook-markdown-cell' : ''} ${selectedCell === index ? 'notebook-cell-selected' : ''}`}
              data-notebook-cell-index={index}
              tabIndex={0}
              key={id}
            >
              <div className="notebook-prompt">{isMarkdown ? 'Markdown' : `In [${runningCell === index ? '*' : execution ?? ' '}]`}</div>
              <div className="notebook-cell-body">
                <div className="notebook-cell-actions">
                  {!isMarkdown && <button type="button" title="Run cell" aria-label={`Run cell ${index + 1}`} disabled={runningCell !== null || runningAll} onClick={() => void executeCell(index)}>{runningCell === index ? <LoaderCircle size={13} className="ai-spin" /> : <Play size={13} />}</button>}
                  <button type="button" title="Add code cell above (A)" aria-label={`Add code cell above cell ${index + 1}`} disabled={runningCell !== null || runningAll} onClick={() => insertCell(index)}><Plus size={12} /><ArrowUp size={12} /></button>
                  <button type="button" title="Add code cell below (B)" aria-label={`Add code cell below cell ${index + 1}`} disabled={runningCell !== null || runningAll} onClick={() => insertCell(index + 1)}><Plus size={12} /><ArrowDown size={12} /></button>
                  {isMarkdown && !editing && <button type="button" title="Edit Markdown" aria-label="Edit Markdown" onClick={() => setEditingMarkdown((previous) => ({ ...previous, [id]: true }))}><Pencil size={13} /></button>}
                  {isMarkdown && editing && <button type="button" title="Finish editing" aria-label="Finish editing" onClick={() => setEditingMarkdown((previous) => ({ ...previous, [id]: false }))}>Done</button>}
                  <details className="notebook-cell-menu">
                    <summary title="More cell actions" aria-label={`More actions for cell ${index + 1}`}><MoreHorizontal size={14} /></summary>
                    <div className="notebook-cell-menu-items">
                      <button type="button" onClick={(event) => { closeCellMenu(event); copyCell(index); }}><ClipboardCopy size={13} />Copy cell <kbd>C</kbd></button>
                      <button type="button" onClick={(event) => { closeCellMenu(event); copyCell(index, true); }}><Scissors size={13} />Cut cell <kbd>X</kbd></button>
                      <button type="button" disabled={!hasCellClipboard || runningCell !== null || runningAll} onClick={(event) => { closeCellMenu(event); pasteCellBelow(index); }}><ClipboardPaste size={13} />Paste below <kbd>V</kbd></button>
                      <button type="button" onClick={(event) => { closeCellMenu(event); insertCell(index, 'markdown'); }}><Plus size={13} /><FileText size={13} />Add Markdown above</button>
                      <button type="button" onClick={(event) => { closeCellMenu(event); insertCell(index + 1, 'markdown'); }}><Plus size={13} /><FileText size={13} />Add Markdown below</button>
                      <button type="button" disabled={runningCell !== null || runningAll || index === 0} onClick={(event) => { closeCellMenu(event); moveCell(index, -1); }}><ArrowUp size={13} />Move up</button>
                      <button type="button" disabled={runningCell !== null || runningAll || index === notebook!.cells.length - 1} onClick={(event) => { closeCellMenu(event); moveCell(index, 1); }}><ArrowDown size={13} />Move down</button>
                      {isMarkdown
                        ? <button type="button" onClick={(event) => { closeCellMenu(event); convertCell(index, 'code'); }}><Code2 size={13} />Convert to Code <kbd>Y</kbd></button>
                        : <button type="button" onClick={(event) => { closeCellMenu(event); convertCell(index, 'markdown'); }}><FileText size={13} />Convert to Markdown <kbd>M</kbd></button>}
                      <button type="button" disabled={runningCell !== null || runningAll} onClick={(event) => { closeCellMenu(event); deleteCell(index); }}><Trash2 size={13} />Delete cell <kbd>D, D</kbd></button>
                    </div>
                  </details>
                </div>
                {isMarkdown ? (
                  editing ? (
                    <textarea
                      className="notebook-markdown-editor"
                      aria-label={`Markdown cell ${index + 1}`}
                      ref={(element) => { if (element) markdownEditors.current.set(id, element); else markdownEditors.current.delete(id); }}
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
                    onEditorReady={(editor) => { if (editor) codeEditors.current.set(id, editor); else codeEditors.current.delete(id); }}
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
      {helpOpen && (
        <div className="notebook-shortcuts-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setHelpOpen(false); focusCell(selectedCell); } }}>
          <section className="notebook-shortcuts-dialog" role="dialog" aria-modal="true" aria-labelledby="notebook-shortcuts-title">
            <header><h2 id="notebook-shortcuts-title">Notebook shortcuts</h2><button type="button" title="Close shortcuts" aria-label="Close shortcuts" onClick={() => { setHelpOpen(false); focusCell(selectedCell); }}><X size={16} /></button></header>
            <table><tbody>
              <tr><th>Shift + Enter</th><td>Run cell and select next</td></tr>
              <tr><th>Ctrl + Enter</th><td>Run cell</td></tr>
              <tr><th>Alt + Enter</th><td>Run cell and insert below</td></tr>
              <tr><th>Esc / Enter</th><td>Command mode / Edit mode</td></tr>
              <tr><th>A / B</th><td>Insert code cell above / below</td></tr>
              <tr><th>D, D / Z</th><td>Delete cell / Undo deletion</td></tr>
              <tr><th>M / Y</th><td>Convert to Markdown / Code</td></tr>
              <tr><th>C / X / V</th><td>Copy / Cut / Paste below</td></tr>
              <tr><th>J / K</th><td>Navigate down / up</td></tr>
              <tr><th>H</th><td>Show keyboard shortcuts</td></tr>
              <tr><th>Ctrl + Shift + P</th><td>Open command palette</td></tr>
              <tr><th>Ctrl + S</th><td>Save notebook</td></tr>
            </tbody></table>
          </section>
        </div>
      )}
    </div>
  );
};