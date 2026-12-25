import React, { useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor';
import { Replace, Search } from 'lucide-react';
import { ensureMonacoSetup } from '../monaco/setupMonaco';
import type { EditorSelectionContext, WorkspaceFile } from '../types/ide';
import type { OrbitLspLanguage } from '../types/bridge';
import { initializeMonacoLsp, registerLspModel } from '../lsp/monacoLsp';

interface MonacoEditorViewProps {
  projectId: string;
  file: WorkspaceFile;
  theme: 'dark' | 'light';
  minimap: boolean;
  breakpointLines: number[];
  onToggleBreakpoint: (path: string, line: number) => void;
  targetLine?: number;
  onContentChange: (path: string, value: string) => void;
  onCursorChange: (line: number, column: number) => void;
  onSelectionChange?: (selection: EditorSelectionContext | null) => void;
  onFocus?: () => void;
  onEditorMetaChange?: (meta: { tabSize: number; eol: 'LF' | 'CRLF' }) => void;
  workspaceFiles?: WorkspaceFile[];
  onDiagnosticCountChange?: (count: number) => void;
  onLanguageServerError?: (message: string) => void;
}

export const MonacoEditorView: React.FC<MonacoEditorViewProps> = ({
  projectId,
  file,
  theme,
  minimap,
  breakpointLines,
  onToggleBreakpoint,
  targetLine,
  onContentChange,
  onCursorChange,
  onSelectionChange,
  onFocus,
  onEditorMetaChange,
  workspaceFiles = [],
  onDiagnosticCountChange,
  onLanguageServerError
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const onContentChangeRef = useRef(onContentChange);
  const onCursorChangeRef = useRef(onCursorChange);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const onFocusRef = useRef(onFocus);
  const onEditorMetaChangeRef = useRef(onEditorMetaChange);
  const activePathRef = useRef(file.path);
  const onDiagnosticCountChangeRef = useRef(onDiagnosticCountChange);
  const onLanguageServerErrorRef = useRef(onLanguageServerError);
  const onToggleBreakpointRef = useRef(onToggleBreakpoint);
  const breakpointDecorationsRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const lspDocumentRef = useRef<{ handle: string; uri: string } | undefined>(undefined);

  onContentChangeRef.current = onContentChange;
  onCursorChangeRef.current = onCursorChange;
  onSelectionChangeRef.current = onSelectionChange;
  onFocusRef.current = onFocus;
  onEditorMetaChangeRef.current = onEditorMetaChange;
  onDiagnosticCountChangeRef.current = onDiagnosticCountChange;
  onLanguageServerErrorRef.current = onLanguageServerError;
  onToggleBreakpointRef.current = onToggleBreakpoint;
  activePathRef.current = file.path;

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    ensureMonacoSetup();
    initializeMonacoLsp(window.orbitBridge, (message) => onLanguageServerErrorRef.current?.(message));

    const editor = monaco.editor.create(container, {
      theme: theme === 'dark' ? 'orbit-dark' : 'orbit-light',
      fontFamily: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace",
      fontSize: 13,
      lineHeight: 21,
      fontLigatures: false,
      tabSize: 4,
      insertSpaces: true,
      minimap: { enabled: minimap },
      glyphMargin: true,
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      renderLineHighlight: 'line',
      padding: { top: 8, bottom: 24 },
      overviewRulerBorder: false,
      hideCursorInOverviewRuler: true
    });

    editorRef.current = editor;
    breakpointDecorationsRef.current = editor.createDecorationsCollection();

    const cursorSub = editor.onDidChangeCursorPosition((e) => {
      onCursorChangeRef.current(e.position.lineNumber, e.position.column);
    });
    const selectionSub = editor.onDidChangeCursorSelection(({ selection }) => {
      if (selection.isEmpty()) {
        onSelectionChangeRef.current?.(null);
        return;
      }
      const model = editor.getModel();
      if (!model) return;
      onSelectionChangeRef.current?.({
        path: activePathRef.current,
        startLine: selection.startLineNumber,
        endLine: selection.endLineNumber,
        text: model.getValueInRange(selection)
      });
    });

    const focusSub = editor.onDidFocusEditorText(() => {
      onFocusRef.current?.();
    });

    const changeSub = editor.onDidChangeModelContent(() => {
      onContentChangeRef.current(activePathRef.current, editor.getValue());
      const registration = lspDocumentRef.current;
      const model = editor.getModel();
      if (registration && model?.uri.toString() === registration.uri) {
        void window.orbitBridge?.changeLanguageServerDocument(registration.handle, model.getValue()).catch((error: unknown) => {
          onLanguageServerErrorRef.current?.(error instanceof Error ? error.message : String(error));
        });
      }
    });
    const mouseSub = editor.onMouseDown((event) => {
      const target = event.target;
      if (
        target.position &&
        (target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN ||
          target.type === monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS)
      ) {
        onToggleBreakpointRef.current(activePathRef.current, target.position.lineNumber);
      }
    });
    const markerSub = monaco.editor.onDidChangeMarkers(() => {
      const model = editor.getModel();
      if (model) onDiagnosticCountChangeRef.current?.(monaco.editor.getModelMarkers({ resource: model.uri }).length);
    });

    const ro = new ResizeObserver(() => {
      editor.layout();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      cursorSub.dispose();
      selectionSub.dispose();
      focusSub.dispose();
      changeSub.dispose();
      mouseSub.dispose();
      markerSub.dispose();
      breakpointDecorationsRef.current?.clear();
      breakpointDecorationsRef.current = null;
      lspDocumentRef.current = undefined;
      editor.dispose();
      editorRef.current = null;
    };
  }, []);

  useEffect(() => {
    breakpointDecorationsRef.current?.set(breakpointLines.map((line) => ({
      range: new monaco.Range(line, 1, line, 1),
      options: {
        glyphMarginClassName: 'orbit-breakpoint-glyph',
        glyphMarginHoverMessage: { value: `Breakpoint at line ${line}` }
      }
    })));
  }, [breakpointLines, file.path]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    let disposed = false;
    let closeRegistration: (() => void) | undefined;
    let openedHandle: string | undefined;
    const bridge = window.orbitBridge;
    const language: OrbitLspLanguage | undefined =
      file.lang === 'python'
        ? 'python'
        : ['typescript', 'typescriptreact', 'javascript', 'javascriptreact'].includes(file.lang)
          ? 'typescript'
          : undefined;

    const attachModel = async () => {
      try {
        const isWorkspaceSource = Boolean(file.diskBacked && language && bridge);
        const uriString = isWorkspaceSource
          ? await bridge!.getWorkspaceFileUri(file.path)
          : `file:///orbit/${projectId}/${file.path}`;
        if (disposed) return;

        const uri = monaco.Uri.parse(uriString);
        let model = monaco.editor.getModel(uri);
        if (!model) model = monaco.editor.createModel(file.content, file.lang, uri);
        else if (model.getValue() !== file.content) model.setValue(file.content);
        if (editor.getModel() !== model) editor.setModel(model);
        onDiagnosticCountChangeRef.current?.(monaco.editor.getModelMarkers({ resource: model.uri }).length);
        onEditorMetaChangeRef.current?.({
          tabSize: model.getOptions().tabSize,
          eol: model.getEOL() === '\r\n' ? 'CRLF' : 'LF'
        });

        if (isWorkspaceSource && bridge && language) {
          const opened = await bridge.openLanguageServerDocument({
            language,
            relativePath: file.path,
            languageId: file.lang,
            text: model.getValue()
          });
          if (disposed) {
            void bridge.closeLanguageServerDocument(opened.handle);
            return;
          }
          openedHandle = opened.handle;
          lspDocumentRef.current = { handle: opened.handle, uri: model.uri.toString() };
          closeRegistration = registerLspModel(model, {
            handle: opened.handle,
            language,
            relativePath: file.path
          });
        }
      } catch (error) {
        if (!disposed) {
          onLanguageServerErrorRef.current?.(error instanceof Error ? error.message : String(error));
        }
      }
    };

    void attachModel();
    return () => {
      disposed = true;
      closeRegistration?.();
      if (openedHandle) {
        if (lspDocumentRef.current?.handle === openedHandle) lspDocumentRef.current = undefined;
        void bridge?.closeLanguageServerDocument(openedHandle);
      }
    };
  }, [projectId, file.path, file.lang]);

  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (model && model.getValue() !== file.content) model.setValue(file.content);
  }, [file.path, file.content]);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor && targetLine && targetLine > 0) {
      editor.setPosition({ lineNumber: targetLine, column: 1 });
      editor.revealLineInCenter(targetLine);
    }
  }, [targetLine]);

  useEffect(() => {
    const supported = new Set(['typescript', 'typescriptreact', 'javascript', 'javascriptreact']);
    for (const workspaceFile of workspaceFiles) {
      if (!supported.has(workspaceFile.lang)) continue;
      const uri = monaco.Uri.parse(`file:///orbit/${projectId}/${workspaceFile.path}`);
      const existing = monaco.editor.getModel(uri);
      if (!existing) monaco.editor.createModel(workspaceFile.content, workspaceFile.lang, uri);
      else if (existing.getValue() !== workspaceFile.content) existing.setValue(workspaceFile.content);
    }
  }, [projectId, workspaceFiles]);

  useEffect(() => {
    monaco.editor.setTheme(theme === 'dark' ? 'orbit-dark' : 'orbit-light');
  }, [theme]);

  useEffect(() => {
    editorRef.current?.updateOptions({ minimap: { enabled: minimap } });
  }, [minimap]);

  return (
    <div className="editor-wrap">
      <div className="monaco-host" ref={hostRef} />
      <div className="editor-find-actions" aria-label="Find in file">
        <button
          type="button"
          title="Find (Ctrl+F)"
          aria-label="Find in file"
          onClick={() => void editorRef.current?.getAction('actions.find')?.run()}
        >
          <Search size={14} />
        </button>
        <button
          type="button"
          title="Find and replace (Ctrl+H)"
          aria-label="Find and replace"
          onClick={() => void editorRef.current?.getAction('editor.action.startFindReplaceAction')?.run()}
        >
          <Replace size={14} />
        </button>
      </div>
    </div>
  );
};
