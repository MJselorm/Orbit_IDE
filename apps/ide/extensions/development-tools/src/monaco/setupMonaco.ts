import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import cssWorker from 'monaco-editor/language/css/css.worker.js?worker';
import jsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
import tsWorker from 'monaco-editor/language/typescript/ts.worker.js?worker';

let initialized = false;

export function ensureMonacoSetup(): void {
  if (initialized) {
    return;
  }
  initialized = true;

  const globalScope = globalThis as typeof globalThis & {
    MonacoEnvironment?: {
      getWorker: (_moduleId: string, label: string) => Worker;
    };
  };

  globalScope.MonacoEnvironment = {
    getWorker(_moduleId: string, label: string): Worker {
      if (label === 'json') {
        return new jsonWorker();
      }
      if (label === 'css' || label === 'scss' || label === 'less') {
        return new cssWorker();
      }
      if (label === 'typescript' || label === 'javascript') {
        return new tsWorker();
      }
      return new editorWorker();
    }
  };

  // Monaco 0.58 retains this API at runtime but marks its top-level type as deprecated.
  const languageService = (monaco.languages as unknown as { typescript?: any }).typescript;
  // Some Monaco bundles expose the TypeScript worker without the legacy defaults API.
  // Keep editor startup resilient in that mode; its worker still supplies the built-in features.
  if (languageService) {
    const compilerOptions = {
      allowJs: true,
      allowNonTsExtensions: true,
      checkJs: true,
      jsx: languageService.JsxEmit.ReactJSX,
      module: languageService.ModuleKind.ESNext,
      moduleResolution: languageService.ModuleResolutionKind.NodeJs,
      target: languageService.ScriptTarget.ESNext,
      noEmit: true
    };
    const diagnostics = { noSemanticValidation: false, noSyntaxValidation: false, noSuggestionDiagnostics: false };
    languageService.typescriptDefaults.setCompilerOptions(compilerOptions);
    languageService.javascriptDefaults.setCompilerOptions(compilerOptions);
    languageService.typescriptDefaults.setDiagnosticsOptions(diagnostics);
    languageService.javascriptDefaults.setDiagnosticsOptions(diagnostics);
    languageService.typescriptDefaults.setEagerModelSync(true);
    languageService.javascriptDefaults.setEagerModelSync(true);
  }

  monaco.editor.defineTheme('orbit-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6a9955', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'c586c0' },
      { token: 'string', foreground: 'ce9178' },
      { token: 'number', foreground: 'b5cea8' },
      { token: 'type.identifier', foreground: '4ec9b0' },
      { token: 'identifier', foreground: 'd4d4d4' }
    ],
    colors: {
      'editor.background': '#1e1e1e',
      'editor.foreground': '#d4d4d4',
      'editor.lineHighlightBackground': '#262626',
      'editorLineNumber.foreground': '#5d5d5d',
      'editorLineNumber.activeForeground': '#cccccc',
      'editor.selectionBackground': '#264f78',
      'editorCursor.foreground': '#aeafad',
      'scrollbarSlider.background': '#4a4a4a55',
      'scrollbarSlider.hoverBackground': '#5a5a5a88'
    }
  });

  monaco.editor.defineTheme('orbit-light', {
    base: 'vs',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#ffffff',
      'editor.foreground': '#222222',
      'editor.lineHighlightBackground': '#f5f5f5',
      'editorLineNumber.foreground': '#999999',
      'editorLineNumber.activeForeground': '#111111'
    }
  });
}
