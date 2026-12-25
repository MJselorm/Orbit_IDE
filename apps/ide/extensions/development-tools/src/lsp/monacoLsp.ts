import * as monaco from 'monaco-editor';
import type { OrbitLspEvent, OrbitLspLanguage, OrbitBridge } from '../types/bridge';

interface LspModelRegistration {
  handle: string;
  language: OrbitLspLanguage;
  relativePath: string;
}

interface LspPosition {
  line: number;
  character: number;
}

interface LspRange {
  start: LspPosition;
  end: LspPosition;
}

interface LspDiagnostic {
  range: LspRange;
  message: string;
  severity?: number;
  code?: string | number;
  source?: string;
}

type JsonObject = Record<string, unknown>;

const registrations = new Map<string, Map<string, LspModelRegistration>>();
const diagnosticsByPath = new Map<string, LspDiagnostic[]>();
const providerDisposables: monaco.IDisposable[] = [];
let subscribedBridge: OrbitBridge | undefined;
let unsubscribeEvents: (() => void) | undefined;
let reportError: (message: string) => void = () => undefined;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isPosition(value: unknown): value is LspPosition {
  if (!isObject(value)) return false;
  const { line, character } = value;
  return typeof line === 'number' && Number.isInteger(line) && line >= 0 &&
    typeof character === 'number' && Number.isInteger(character) && character >= 0;
}

function isRange(value: unknown): value is LspRange {
  if (!isObject(value) || !isPosition(value.start) || !isPosition(value.end)) return false;
  return value.start.line <= value.end.line &&
    (value.start.line < value.end.line || value.start.character <= value.end.character);
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\/+/, '');
}

function toMonacoRange(range: LspRange): monaco.Range {
  return new monaco.Range(
    range.start.line + 1,
    range.start.character + 1,
    range.end.line + 1,
    range.end.character + 1
  );
}

function toLspPosition(position: monaco.Position): LspPosition {
  return { line: position.lineNumber - 1, character: position.column - 1 };
}

function toLspRange(range: monaco.Range): LspRange {
  return {
    start: { line: range.startLineNumber - 1, character: range.startColumn - 1 },
    end: { line: range.endLineNumber - 1, character: range.endColumn - 1 }
  };
}

function toDiagnostic(value: unknown): LspDiagnostic | null {
  if (!isObject(value) || !isRange(value.range) || !isString(value.message)) return null;
  return {
    range: value.range,
    message: value.message,
    ...(typeof value.severity === 'number' ? { severity: value.severity } : {}),
    ...(isString(value.code) || typeof value.code === 'number' ? { code: value.code } : {}),
    ...(isString(value.source) ? { source: value.source } : {})
  };
}

function applyDiagnostics(model: monaco.editor.ITextModel, diagnostics: LspDiagnostic[]): void {
  monaco.editor.setModelMarkers(
    model,
    'orbit-lsp',
    diagnostics.map((diagnostic) => ({
      severity:
        diagnostic.severity === 1
          ? monaco.MarkerSeverity.Error
          : diagnostic.severity === 2
            ? monaco.MarkerSeverity.Warning
            : diagnostic.severity === 3
              ? monaco.MarkerSeverity.Info
              : monaco.MarkerSeverity.Hint,
      message: diagnostic.message,
      startLineNumber: diagnostic.range.start.line + 1,
      startColumn: diagnostic.range.start.character + 1,
      endLineNumber: diagnostic.range.end.line + 1,
      endColumn: diagnostic.range.end.character + 1,
      ...(diagnostic.code !== undefined ? { code: String(diagnostic.code) } : {}),
      ...(diagnostic.source ? { source: diagnostic.source } : {})
    }))
  );
}

function handleEvent(event: OrbitLspEvent): void {
  if (event.type === 'status') {
    if (event.status.state !== 'stopped') return;
    for (const [uri, modelRegistrations] of registrations) {
      if (![...modelRegistrations.values()].some((registration) => registration.language === event.status.language)) continue;
      const model = monaco.editor.getModel(monaco.Uri.parse(uri));
      if (model) monaco.editor.setModelMarkers(model, 'orbit-lsp', []);
      for (const registration of modelRegistrations.values()) {
        if (registration.language === event.status.language) {
          diagnosticsByPath.delete(normalizePath(registration.relativePath));
        }
      }
    }
    return;
  }
  if (event.type !== 'diagnostics') return;
  const path = normalizePath(event.relativePath);
  const diagnostics = event.diagnostics.map(toDiagnostic).filter((item): item is LspDiagnostic => item !== null);
  diagnosticsByPath.set(path, diagnostics);
  for (const uri of registrations.keys()) {
    const active = registrations.get(uri)?.values().next().value;
    if (!active || normalizePath(active.relativePath) !== path) continue;
    const model = monaco.editor.getModel(monaco.Uri.parse(uri));
    if (model) applyDiagnostics(model, diagnostics);
  }
}

function request(
  model: monaco.editor.ITextModel,
  method: string,
  params: JsonObject,
  token: monaco.CancellationToken
): Promise<unknown> {
  const registration = registrations.get(model.uri.toString())?.values().next().value;
  if (!registration || !subscribedBridge) return Promise.resolve(null);
  const requestId = crypto.randomUUID();
  const cancellation = token.onCancellationRequested(() => {
    void subscribedBridge?.cancelLanguageServerRequest(requestId);
  });

  return subscribedBridge
    .requestLanguageServer(registration.language, registration.handle, requestId, method, params)
    .catch((error: unknown) => {
      if (!token.isCancellationRequested) {
        reportError(error instanceof Error ? error.message : String(error));
      }
      return null;
    })
    .finally(() => cancellation.dispose());
}

function locationFromLsp(value: unknown): monaco.languages.Location | monaco.languages.LocationLink | null {
  if (!isObject(value)) return null;
  const uri = isString(value.uri) ? value.uri : isString(value.targetUri) ? value.targetUri : null;
  const range = isRange(value.range) ? value.range : isRange(value.targetRange) ? value.targetRange : null;
  if (!uri || !range) return null;
  return { uri: monaco.Uri.parse(uri), range: toMonacoRange(range) };
}

function locationsFromLsp(value: unknown): monaco.languages.Location[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(locationFromLsp)
    .filter((location): location is monaco.languages.Location => location !== null && 'uri' in location);
}

function toTextEdit(value: unknown): monaco.languages.TextEdit | null {
  if (!isObject(value) || !isRange(value.range) || !isString(value.newText)) return null;
  return { range: toMonacoRange(value.range), text: value.newText };
}

function toCompletionTextEdit(value: unknown): monaco.languages.TextEdit | null {
  if (!isObject(value)) return null;
  if (isRange(value.range)) return toTextEdit(value);
  if (isObject(value.range) && isRange(value.range.replace) && isString(value.newText)) {
    return { range: toMonacoRange(value.range.replace), text: value.newText };
  }
  return null;
}

function toWorkspaceEdit(value: unknown): monaco.languages.WorkspaceEdit | null {
  if (!isObject(value)) return null;
  const edits: monaco.languages.IWorkspaceTextEdit[] = [];
  const changes = isObject(value.changes) ? value.changes : null;
  if (changes) {
    for (const [uri, rawEdits] of Object.entries(changes)) {
      if (!Array.isArray(rawEdits)) continue;
      for (const rawEdit of rawEdits) {
        const edit = toTextEdit(rawEdit);
        if (edit) edits.push({ resource: monaco.Uri.parse(uri), textEdit: edit, versionId: undefined });
      }
    }
  }
  if (Array.isArray(value.documentChanges)) {
    for (const change of value.documentChanges) {
      if (!isObject(change) || !isObject(change.textDocument) || !isString(change.textDocument.uri)) continue;
      if (!Array.isArray(change.edits)) continue;
      for (const rawEdit of change.edits) {
        const edit = toTextEdit(rawEdit);
        if (edit) {
          edits.push({
            resource: monaco.Uri.parse(change.textDocument.uri),
            textEdit: edit,
            versionId: typeof change.textDocument.version === 'number' ? change.textDocument.version : undefined
          });
        }
      }
    }
  }
  return { edits };
}

function markdown(value: unknown): string | monaco.IMarkdownString | undefined {
  if (isString(value)) return value;
  if (!isObject(value) || !isString(value.value)) return undefined;
  if (value.kind === 'plaintext') {
    return value.value.replace(/[\\`*_{}\[\]()#+.!|>-]/g, '\\$&');
  }
  return value.value;
}

function mapCompletionKind(value: unknown): monaco.languages.CompletionItemKind {
  const kinds: Record<number, monaco.languages.CompletionItemKind> = {
    1: monaco.languages.CompletionItemKind.Text,
    2: monaco.languages.CompletionItemKind.Method,
    3: monaco.languages.CompletionItemKind.Function,
    4: monaco.languages.CompletionItemKind.Constructor,
    5: monaco.languages.CompletionItemKind.Field,
    6: monaco.languages.CompletionItemKind.Variable,
    7: monaco.languages.CompletionItemKind.Class,
    8: monaco.languages.CompletionItemKind.Interface,
    9: monaco.languages.CompletionItemKind.Module,
    10: monaco.languages.CompletionItemKind.Property,
    11: monaco.languages.CompletionItemKind.Unit,
    12: monaco.languages.CompletionItemKind.Value,
    13: monaco.languages.CompletionItemKind.Enum,
    14: monaco.languages.CompletionItemKind.Keyword,
    15: monaco.languages.CompletionItemKind.Snippet,
    16: monaco.languages.CompletionItemKind.Color,
    17: monaco.languages.CompletionItemKind.File,
    18: monaco.languages.CompletionItemKind.Reference,
    19: monaco.languages.CompletionItemKind.Folder,
    20: monaco.languages.CompletionItemKind.EnumMember,
    21: monaco.languages.CompletionItemKind.Constant,
    22: monaco.languages.CompletionItemKind.Struct,
    23: monaco.languages.CompletionItemKind.Event,
    24: monaco.languages.CompletionItemKind.Operator,
    25: monaco.languages.CompletionItemKind.TypeParameter
  };
  return typeof value === 'number' ? kinds[value] ?? monaco.languages.CompletionItemKind.Text : monaco.languages.CompletionItemKind.Text;
}

function completionItem(value: unknown, model: monaco.editor.ITextModel, position: monaco.Position): monaco.languages.CompletionItem | null {
  if (!isObject(value) || !isString(value.label)) return null;
  const rawTextEdit = isObject(value.textEdit) ? value.textEdit : null;
  const edit = rawTextEdit ? toCompletionTextEdit(rawTextEdit) : null;
  const word = model.getWordUntilPosition(position);
  const defaultRange = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
  const text = edit?.text ?? (isString(value.insertText) ? value.insertText : value.label);
  const additionalTextEdits = Array.isArray(value.additionalTextEdits)
    ? value.additionalTextEdits.map(toTextEdit).filter((item): item is monaco.languages.TextEdit => item !== null)
    : undefined;
  return {
    label: value.label,
    kind: mapCompletionKind(value.kind),
    insertText: text,
    range: edit?.range ?? defaultRange,
    ...(isString(value.detail) ? { detail: value.detail } : {}),
    ...(markdown(value.documentation) ? { documentation: markdown(value.documentation) } : {}),
    ...(isString(value.sortText) ? { sortText: value.sortText } : {}),
    ...(isString(value.filterText) ? { filterText: value.filterText } : {}),
    ...(value.insertTextFormat === 2 ? { insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet } : {}),
    ...(Array.isArray(value.commitCharacters) ? { commitCharacters: value.commitCharacters.filter(isString) } : {}),
    ...(additionalTextEdits ? { additionalTextEdits } : {})
  };
}

function toDiagnosticMarkers(model: monaco.editor.ITextModel, range: monaco.Range): LspDiagnostic[] {
  return monaco.editor
    .getModelMarkers({ resource: model.uri })
    .filter((marker) => {
      const startsBeforeRangeEnds =
        marker.startLineNumber < range.endLineNumber ||
        (marker.startLineNumber === range.endLineNumber && marker.startColumn <= range.endColumn);
      const endsAfterRangeStarts =
        marker.endLineNumber > range.startLineNumber ||
        (marker.endLineNumber === range.startLineNumber && marker.endColumn >= range.startColumn);
      return startsBeforeRangeEnds && endsAfterRangeStarts;
    })
    .map((marker) => ({
      range: {
        start: { line: marker.startLineNumber - 1, character: marker.startColumn - 1 },
        end: { line: marker.endLineNumber - 1, character: marker.endColumn - 1 }
      },
      message: marker.message,
      ...(marker.code !== undefined ? { code: typeof marker.code === 'string' ? marker.code : String(marker.code.value) } : {}),
      ...(marker.source ? { source: marker.source } : {})
    }));
}

function setupProviders(bridge: OrbitBridge): void {
  if (subscribedBridge === bridge) return;
  unsubscribeEvents?.();
  subscribedBridge = bridge;
  unsubscribeEvents = bridge.onLanguageServerEvent(handleEvent);

  const supportedLanguages = ['typescript', 'typescriptreact', 'javascript', 'javascriptreact', 'python'];
  for (const languageId of supportedLanguages) {
    providerDisposables.push(
      monaco.languages.registerCompletionItemProvider(languageId, {
        triggerCharacters: ['.', '"', "'", '/', '@', '<', '#'],
        async provideCompletionItems(model, position, context, token) {
          const result = await request(
            model,
            'textDocument/completion',
            {
              textDocument: { uri: model.uri.toString() },
              position: toLspPosition(position),
              context: {
                triggerKind: context.triggerKind === monaco.languages.CompletionTriggerKind.TriggerCharacter ? 2 : 1,
                ...(context.triggerCharacter ? { triggerCharacter: context.triggerCharacter } : {})
              }
            },
            token
          );
          const value = isObject(result) && 'items' in result ? result.items : result;
          if (!Array.isArray(value)) return { suggestions: [] };
          return {
            suggestions: value
              .map((item) => completionItem(item, model, position))
              .filter((item): item is monaco.languages.CompletionItem => item !== null)
          };
        }
      })
    );

    providerDisposables.push(
      monaco.languages.registerHoverProvider(languageId, {
        async provideHover(model, position, token) {
          const result = await request(
            model,
            'textDocument/hover',
            { textDocument: { uri: model.uri.toString() }, position: toLspPosition(position) },
            token
          );
          if (!isObject(result)) return null;
          const rawContents = Array.isArray(result.contents) ? result.contents : [result.contents];
          const contents = rawContents
            .map((content) => {
              if (isString(content)) return { value: content };
              if (isObject(content) && isString(content.value)) {
                const formatted = markdown(content);
                if (typeof formatted === 'string') return { value: formatted };
                return formatted;
              }
              return undefined;
            })
            .filter((content): content is monaco.IMarkdownString => content !== undefined);
          const range = isRange(result.range) ? toMonacoRange(result.range) : undefined;
          return contents.length ? { contents, ...(range ? { range } : {}) } : null;
        }
      })
    );

    providerDisposables.push(
      monaco.languages.registerDefinitionProvider(languageId, {
        async provideDefinition(model, position, token) {
          const result = await request(
            model,
            'textDocument/definition',
            { textDocument: { uri: model.uri.toString() }, position: toLspPosition(position) },
            token
          );
          if (Array.isArray(result)) return result.map(locationFromLsp).filter((item) => item !== null);
          return locationFromLsp(result);
        }
      })
    );

    providerDisposables.push(
      monaco.languages.registerReferenceProvider(languageId, {
        async provideReferences(model, position, context, token) {
          const result = await request(
            model,
            'textDocument/references',
            {
              textDocument: { uri: model.uri.toString() },
              position: toLspPosition(position),
              context: { includeDeclaration: context.includeDeclaration }
            },
            token
          );
          return locationsFromLsp(result);
        }
      })
    );

    providerDisposables.push(
      monaco.languages.registerRenameProvider(languageId, {
        async provideRenameEdits(model, position, newName, token) {
          const result = await request(
            model,
            'textDocument/rename',
            { textDocument: { uri: model.uri.toString() }, position: toLspPosition(position), newName },
            token
          );
          return toWorkspaceEdit(result) ?? { edits: [] };
        }
      })
    );

    providerDisposables.push(
      monaco.languages.registerCodeActionProvider(languageId, {
        async provideCodeActions(model, range, context, token) {
          const result = await request(
            model,
            'textDocument/codeAction',
            {
              textDocument: { uri: model.uri.toString() },
              range: toLspRange(range),
              context: {
                diagnostics: toDiagnosticMarkers(model, range),
                ...(context.only ? { only: [context.only] } : {})
              }
            },
            token
          );
          const actions = (Array.isArray(result) ? result : []).flatMap((rawAction) => {
            if (!isObject(rawAction) || !isString(rawAction.title)) return [];
            const edit = toWorkspaceEdit(rawAction.edit);
            if (!edit) return [];
            return [{
              title: rawAction.title,
              edit,
              ...(isString(rawAction.kind) ? { kind: rawAction.kind } : {}),
              ...(rawAction.isPreferred === true ? { isPreferred: true } : {})
            }];
          });
          return { actions, dispose: () => undefined };
        }
      })
    );

    providerDisposables.push(
      monaco.languages.registerDocumentFormattingEditProvider(languageId, {
        async provideDocumentFormattingEdits(model, options, token) {
          const result = await request(
            model,
            'textDocument/formatting',
            {
              textDocument: { uri: model.uri.toString() },
              options: { tabSize: options.tabSize, insertSpaces: options.insertSpaces }
            },
            token
          );
          return Array.isArray(result)
            ? result.map(toTextEdit).filter((edit): edit is monaco.languages.TextEdit => edit !== null)
            : [];
        }
      })
    );

    providerDisposables.push(
      monaco.languages.registerSignatureHelpProvider(languageId, {
        signatureHelpTriggerCharacters: ['(', ','],
        signatureHelpRetriggerCharacters: [')'],
        async provideSignatureHelp(model, position, token, context) {
          const result = await request(
            model,
            'textDocument/signatureHelp',
            {
              textDocument: { uri: model.uri.toString() },
              position: toLspPosition(position),
              context: {
                triggerKind: context.triggerKind,
                isRetrigger: context.isRetrigger,
                ...(context.triggerCharacter ? { triggerCharacter: context.triggerCharacter } : {})
              }
            },
            token
          );
          if (!isObject(result) || !Array.isArray(result.signatures)) return null;
          const signatures = result.signatures.flatMap((rawSignature) => {
            if (!isObject(rawSignature) || !isString(rawSignature.label)) return [];
            const parameters = Array.isArray(rawSignature.parameters)
              ? rawSignature.parameters.flatMap((rawParameter) => {
                  if (!isObject(rawParameter) || !(isString(rawParameter.label) || (
                    Array.isArray(rawParameter.label) && rawParameter.label.length === 2 &&
                    typeof rawParameter.label[0] === 'number' && typeof rawParameter.label[1] === 'number'
                  ))) return [];
                  return [{
                    label: rawParameter.label as string | [number, number],
                    ...(markdown(rawParameter.documentation) ? { documentation: markdown(rawParameter.documentation) } : {})
                  }];
                })
              : [];
            return [{
              label: rawSignature.label,
              parameters,
              ...(markdown(rawSignature.documentation) ? { documentation: markdown(rawSignature.documentation) } : {}),
              ...(typeof rawSignature.activeParameter === 'number' ? { activeParameter: rawSignature.activeParameter } : {})
            }];
          });
          if (signatures.length === 0) return null;
          return {
            value: {
              signatures,
              activeSignature: typeof result.activeSignature === 'number' ? result.activeSignature : 0,
              activeParameter: typeof result.activeParameter === 'number' ? result.activeParameter : 0
            },
            dispose: () => undefined
          };
        }
      })
    );
  }
}

export function initializeMonacoLsp(
  bridge: OrbitBridge | undefined,
  onError: (message: string) => void
): void {
  reportError = onError;
  if (bridge) setupProviders(bridge);
}

export function registerLspModel(
  model: monaco.editor.ITextModel,
  registration: LspModelRegistration
): () => void {
  const uri = model.uri.toString();
  let modelRegistrations = registrations.get(uri);
  if (!modelRegistrations) {
    modelRegistrations = new Map();
    registrations.set(uri, modelRegistrations);
  }
  modelRegistrations.set(registration.handle, registration);
  const diagnostics = diagnosticsByPath.get(normalizePath(registration.relativePath));
  if (diagnostics) applyDiagnostics(model, diagnostics);
  return () => {
    const currentRegistrations = registrations.get(uri);
    currentRegistrations?.delete(registration.handle);
    if (currentRegistrations?.size === 0) {
      registrations.delete(uri);
      monaco.editor.setModelMarkers(model, 'orbit-lsp', []);
    }
  };
}

export function diagnosticsForPath(relativePath: string): LspDiagnostic[] {
  return diagnosticsByPath.get(normalizePath(relativePath)) ?? [];
}

export function disposeMonacoLspProviders(): void {
  for (const disposable of providerDisposables.splice(0)) disposable.dispose();
  registrations.clear();
  diagnosticsByPath.clear();
  unsubscribeEvents?.();
  unsubscribeEvents = undefined;
  subscribedBridge = undefined;
}
