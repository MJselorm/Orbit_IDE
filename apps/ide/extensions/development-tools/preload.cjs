const { contextBridge, ipcRenderer } = require('electron');

const ALLOWED_WINDOW_ACTIONS = new Set(['minimize', 'toggle-maximize', 'close']);

contextBridge.exposeInMainWorld('orbitBridge', {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  },
  isAuthConfigured: () => ipcRenderer.invoke('orbit:auth-configured'),
  getAuthSession: () => ipcRenderer.invoke('orbit:auth-session'),
  signInWithGoogle: () => ipcRenderer.invoke('orbit:auth-google-start'),
  signOut: () => ipcRenderer.invoke('orbit:auth-sign-out'),
  onGoogleAuthCallback: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, result) => callback(result);
    ipcRenderer.on('orbit:auth-google-callback', listener);
    void ipcRenderer.invoke('orbit:auth-google-callback-subscribe');
    return () => {
      ipcRenderer.removeListener('orbit:auth-google-callback', listener);
      void ipcRenderer.invoke('orbit:auth-google-callback-unsubscribe');
    };
  },
  onCloseRequest: (callback) => {
    if (typeof callback !== 'function') {
      return () => {};
    }
    const listener = () => callback();
    ipcRenderer.on('orbit:close-request', listener);
    return () => {
      ipcRenderer.removeListener('orbit:close-request', listener);
    };
  },
  getAppInfo: () => ipcRenderer.invoke('orbit:app-info'),
  readDiagnostics: (limit) => ipcRenderer.invoke('orbit:diagnostics-read', limit),
  readProjectMemory: () => ipcRenderer.invoke('orbit:project-memory-read'),
  addProjectMemory: (entry) => ipcRenderer.invoke('orbit:project-memory-add', entry),
  clearProjectMemory: () => ipcRenderer.invoke('orbit:project-memory-clear'),
  openWorkspace: () => ipcRenderer.invoke('orbit:workspace-open'),
  openRecentWorkspace: (workspacePath) => ipcRenderer.invoke('orbit:workspace-open-recent', workspacePath),
  createWorkspace: () => ipcRenderer.invoke('orbit:workspace-create'),
  getProjectTemplates: () => ipcRenderer.invoke('orbit:project-templates'),
  readProjectConfig: () => ipcRenderer.invoke('orbit:workspace-config-read'),
  writeProjectConfig: (config) => ipcRenderer.invoke('orbit:workspace-config-write', config),
  listWorkspaceProfiles: () => ipcRenderer.invoke('orbit:workspace-profiles'),
  listExtensions: () => ipcRenderer.invoke('orbit:extensions-list'),
  installExtension: () => ipcRenderer.invoke('orbit:extensions-install'),
  removeExtension: (extensionId) => ipcRenderer.invoke('orbit:extensions-remove', extensionId),
  closeWorkspace: () => ipcRenderer.invoke('orbit:workspace-close'),
  getRecentWorkspaces: () => ipcRenderer.invoke('orbit:workspace-recent'),
  getPracticalCatalog: () => ipcRenderer.invoke('orbit:practicals-read'),
  savePracticalCatalog: (catalog) => ipcRenderer.invoke('orbit:practicals-write', catalog),
  importPracticalCatalog: () => ipcRenderer.invoke('orbit:practicals-import'),
  evaluatePractical: (questionId, relativePath, options) => ipcRenderer.invoke('orbit:practicals-evaluate', questionId, relativePath, options),
  getPracticalAttempts: () => ipcRenderer.invoke('orbit:practicals-attempts'),
  getPracticalReport: () => ipcRenderer.invoke('orbit:practicals-report'),
  submitPractical: (submission) => ipcRenderer.invoke('orbit:practicals-submit', submission),
  saveWorkspaceSession: (session) => ipcRenderer.invoke('orbit:workspace-session-save', session),
  restoreWorkspaceSession: () => ipcRenderer.invoke('orbit:workspace-session-restore'),
  getWorkspaceTree: () => ipcRenderer.invoke('orbit:workspace-tree'),
  getLanguageFiles: () => ipcRenderer.invoke('orbit:workspace-language-files'),
  getWorkspaceFileUri: (relativePath) => ipcRenderer.invoke('orbit:workspace-file-uri', relativePath),
  startLanguageServer: (language) => ipcRenderer.invoke('orbit:lsp-start', language),
  restartLanguageServer: (language) => ipcRenderer.invoke('orbit:lsp-restart', language),
  stopLanguageServer: (language) => ipcRenderer.invoke('orbit:lsp-stop', language),
  getLanguageServerStatuses: () => ipcRenderer.invoke('orbit:lsp-statuses'),
  openLanguageServerDocument: (document) => ipcRenderer.invoke('orbit:lsp-document-open', document),
  changeLanguageServerDocument: (handle, text) =>
    ipcRenderer.invoke('orbit:lsp-document-change', handle, text),
  saveLanguageServerDocument: (handle) => ipcRenderer.invoke('orbit:lsp-document-save', handle),
  closeLanguageServerDocument: (handle) => ipcRenderer.invoke('orbit:lsp-document-close', handle),
  requestLanguageServer: (language, handle, requestId, method, params) =>
    ipcRenderer.invoke('orbit:lsp-request', language, handle, requestId, method, params),
  cancelLanguageServerRequest: (requestId) =>
    ipcRenderer.invoke('orbit:lsp-request-cancel', requestId),
  onLanguageServerEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('orbit:lsp-event', listener);
    return () => ipcRenderer.removeListener('orbit:lsp-event', listener);
  },
  getProjectContext: (query) => ipcRenderer.invoke('orbit:workspace-project-context', query),
  getWorkspaceImage: (relativePath) => ipcRenderer.invoke('orbit:workspace-image', relativePath),
  readClipboardText: () => ipcRenderer.invoke('orbit:clipboard-read-text'),
  getAIProviders: () => ipcRenderer.invoke('orbit:ai-providers'),
  getAIProviderConfigs: () => ipcRenderer.invoke('orbit:ai-provider-configs'),
  getAIModels: (providerId) => ipcRenderer.invoke('orbit:ai-models', providerId),
  setAIProviderConfig: (providerId, config) => ipcRenderer.invoke('orbit:ai-provider-config-set', providerId, config),
  setAIProviderApiKey: (providerId, apiKey) => ipcRenderer.invoke('orbit:ai-api-key-set', providerId, apiKey),
  removeAIProviderApiKey: (providerId) => ipcRenderer.invoke('orbit:ai-api-key-remove', providerId),
  getAIConversations: () => ipcRenderer.invoke('orbit:ai-conversations'),
  getAIConversation: (conversationId) => ipcRenderer.invoke('orbit:ai-conversation-get', conversationId),
  createAIConversation: (providerId) => ipcRenderer.invoke('orbit:ai-conversation-create', providerId),
  deleteAIConversation: (conversationId) => ipcRenderer.invoke('orbit:ai-conversation-delete', conversationId),
  getAIUsage: () => ipcRenderer.invoke('orbit:ai-usage'),
  sendAIMessage: (requestId, message) => ipcRenderer.invoke('orbit:ai-send-message', requestId, message),
  getAgentTasks: (before) => ipcRenderer.invoke('orbit:agent-tasks', before),
  getAgentTask: (taskId) => ipcRenderer.invoke('orbit:agent-task-get', taskId),
  getAgentTaskEvents: (taskId, after) => ipcRenderer.invoke('orbit:agent-task-events', taskId, after),
  subscribeAgentTaskEvents: (taskId, after) =>
    ipcRenderer.invoke('orbit:agent-task-events-subscribe', taskId, after),
  unsubscribeAgentTaskEvents: (taskId) =>
    ipcRenderer.invoke('orbit:agent-task-events-unsubscribe', taskId),
  onAgentTaskEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('orbit:agent-task-event', listener);
    return () => ipcRenderer.removeListener('orbit:agent-task-event', listener);
  },
  createAgentTask: (submission) => ipcRenderer.invoke('orbit:agent-task-create', submission),
  addAgentTaskMessage: (taskId, submission) => ipcRenderer.invoke('orbit:agent-task-message', taskId, submission),
  cancelAgentTask: (taskId) => ipcRenderer.invoke('orbit:agent-task-cancel', taskId),
  resumeAgentTask: (taskId, requestId) => ipcRenderer.invoke('orbit:agent-task-resume', taskId, requestId),
  retryAgentTask: (taskId, previousRequestId, submission) =>
    ipcRenderer.invoke('orbit:agent-task-retry', taskId, previousRequestId, submission),
  deleteAgentTask: (taskId) => ipcRenderer.invoke('orbit:agent-task-delete', taskId),
  approveAgentAction: (taskId, actionId) =>
    ipcRenderer.invoke('orbit:agent-action-approve', taskId, actionId),
  rejectAgentAction: (taskId, actionId) =>
    ipcRenderer.invoke('orbit:agent-action-reject', taskId, actionId),
  startAgentAction: (taskId, actionId) =>
    ipcRenderer.invoke('orbit:agent-action-start', taskId, actionId),
  finishAgentAction: (taskId, actionId, result) =>
    ipcRenderer.invoke('orbit:agent-action-finish', taskId, actionId, result),
  applyAgentFileAction: (taskId, actionId) =>
    ipcRenderer.invoke('orbit:agent-action-apply-files', taskId, actionId),
  getAgentCommandReview: (taskId, actionId) =>
    ipcRenderer.invoke('orbit:agent-command-review', taskId, actionId),
  runAgentCommand: (taskId, actionId) =>
    ipcRenderer.invoke('orbit:agent-command-run', taskId, actionId),
  cancelAgentCommand: (taskId, actionId) =>
    ipcRenderer.invoke('orbit:agent-command-cancel', taskId, actionId),
  onAgentCommandEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('orbit:agent-command-event', listener);
    return () => ipcRenderer.removeListener('orbit:agent-command-event', listener);
  },
  onAIStreamEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('orbit:ai-stream-event', listener);
    return () => ipcRenderer.removeListener('orbit:ai-stream-event', listener);
  },
  getGitStatus: () => ipcRenderer.invoke('orbit:git-status'),
  getGitDiff: (relativePath, staged) => ipcRenderer.invoke('orbit:git-diff', relativePath, staged),
  gitStage: (paths) => ipcRenderer.invoke('orbit:git-stage', paths),
  gitUnstage: (paths) => ipcRenderer.invoke('orbit:git-unstage', paths),
  gitCommit: (message) => ipcRenderer.invoke('orbit:git-commit', message),
  gitCreateBranch: (name) => ipcRenderer.invoke('orbit:git-create-branch', name),
  gitSwitchBranch: (name) => ipcRenderer.invoke('orbit:git-switch-branch', name),
  getGitBranches: () => ipcRenderer.invoke('orbit:git-branches'),
  gitPull: () => ipcRenderer.invoke('orbit:git-pull'),
  gitPush: () => ipcRenderer.invoke('orbit:git-push'),
  getGitHistory: () => ipcRenderer.invoke('orbit:git-history'),
  searchWorkspace: (query, folder) => ipcRenderer.invoke('orbit:workspace-search', query, folder),
  createTerminal: (relativeCwd) => ipcRenderer.invoke('orbit:terminal-create', relativeCwd),
  selectTerminalWorkingDirectory: () => ipcRenderer.invoke('orbit:terminal-select-cwd'),
  closeTerminal: (id) => ipcRenderer.invoke('orbit:terminal-close', id),
  startTerminal: (id) => ipcRenderer.invoke('orbit:terminal-start', id),
  attachTerminal: (id) => ipcRenderer.send('orbit:terminal-attach', id),
  writeTerminal: (id, data) => ipcRenderer.send('orbit:terminal-input', id, data),
  resizeTerminal: (id, cols, rows) => ipcRenderer.send('orbit:terminal-resize', id, cols, rows),
  onTerminalData: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('orbit:terminal-data', listener);
    return () => ipcRenderer.removeListener('orbit:terminal-data', listener);
  },
  onTerminalExit: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('orbit:terminal-exit', listener);
    return () => ipcRenderer.removeListener('orbit:terminal-exit', listener);
  },
  detectRuntimes: () => ipcRenderer.invoke('orbit:runtimes-detect'),
  runProgram: (relativePath, externalToken) => ipcRenderer.invoke('orbit:execution-run', relativePath, externalToken),
  runNotebookCell: (relativePath, kernelId, code) => ipcRenderer.invoke('orbit:notebook-cell-run', relativePath, kernelId, code),
  stopProgram: (id) => ipcRenderer.invoke('orbit:execution-stop', id),
  writeProgramInput: (id, data) => ipcRenderer.send('orbit:execution-input', id, data),
  onExecutionData: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('orbit:execution-data', listener);
    return () => ipcRenderer.removeListener('orbit:execution-data', listener);
  },
  onExecutionExit: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('orbit:execution-exit', listener);
    return () => ipcRenderer.removeListener('orbit:execution-exit', listener);
  },
  startDebug: (relativePath) => ipcRenderer.invoke('orbit:debug-start', relativePath),
  stopDebug: (id) => ipcRenderer.invoke('orbit:debug-stop', id),
  sendDebugRequest: (id, request) => ipcRenderer.invoke('orbit:debug-request', id, request),
  onDebugEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('orbit:debug-event', listener);
    return () => ipcRenderer.removeListener('orbit:debug-event', listener);
  },
  openWorkspaceFile: () => ipcRenderer.invoke('orbit:workspace-open-file'),
  openStandaloneFile: () => ipcRenderer.invoke('orbit:standalone-open-file'),
  createStandaloneFile: () => ipcRenderer.invoke('orbit:standalone-create-file'),
  saveStandaloneFile: (token, content) =>
    ipcRenderer.invoke('orbit:standalone-save-file', token, content),
  saveStandaloneFileAs: (suggestedPath, content) =>
    ipcRenderer.invoke('orbit:standalone-save-as', suggestedPath, content),
  readWorkspaceFile: (relativePath) =>
    ipcRenderer.invoke('orbit:workspace-read-file', relativePath),
  writeWorkspaceFile: (relativePath, content) =>
    ipcRenderer.invoke('orbit:workspace-write-file', relativePath, content),
  applyWorkspaceChanges: (changes) => ipcRenderer.invoke('orbit:workspace-apply-changes', changes),
  saveWorkspaceFileAs: (suggestedPath, content) =>
    ipcRenderer.invoke('orbit:workspace-save-as', suggestedPath, content),
  createWorkspaceFile: (relativePath) =>
    ipcRenderer.invoke('orbit:workspace-create-file', relativePath),
  createWorkspaceFolder: (relativePath) =>
    ipcRenderer.invoke('orbit:workspace-create-folder', relativePath),
  renameWorkspaceEntry: (oldRelativePath, newRelativePath) =>
    ipcRenderer.invoke('orbit:workspace-rename', oldRelativePath, newRelativePath),
  deleteWorkspaceEntry: (relativePath) =>
    ipcRenderer.invoke('orbit:workspace-delete', relativePath),
  undoWorkspaceDelete: (token) => ipcRenderer.invoke('orbit:workspace-delete-undo', token),
  allowWindowClose: () => ipcRenderer.send('orbit:allow-close'),
  windowControl: (action) => {
    if (typeof action === 'string' && ALLOWED_WINDOW_ACTIONS.has(action)) {
      ipcRenderer.send('orbit:window-control', action);
    }
  },
  onWindowStateChange: (callback) => {
    if (typeof callback !== 'function') {
      return () => {};
    }
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('orbit:window-state', listener);
    return () => {
      ipcRenderer.removeListener('orbit:window-state', listener);
    };
  }
});
