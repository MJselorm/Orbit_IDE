import type { TreeNode, WorkspaceSearchResult } from './ide';

export interface OrbitAppInfo {
  name: string;
  version: string;
  platform: string;
}

export interface AIProvider {
  id: string;
  name: string;
  defaultBaseUrl: string;
  defaultModel?: string;
  defaultModelLabel?: string;
  allowedModels?: AIModel[];
  hasApiKey?: boolean;
  requiresApiKey: boolean;
}

export interface AIModel {
  id: string;
  name: string;
}

export interface AIProviderConfig {
  providerId: string;
  model?: string;
  baseUrl?: string;
  hasApiKey: boolean;
}

export interface AIConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  complete?: boolean;
  attachments?: AIContextAttachment[];
}

export interface AIContextAttachment {
  name: string;
  content?: string;
  mimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
  dataUrl?: string;
}

export interface WorkspaceImageAttachment {
  path: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  dataUrl: string;
}

export interface AIWorkspaceChange {
  path: string;
  operation: 'create' | 'modify';
  originalContent: string | null;
  content: string;
}

export interface AIWorkspaceChangeResult {
  path: string;
  operation: 'create' | 'modify';
}

export interface AIConversation {
  id: string;
  providerId: string;
  createdAt: number;
  updatedAt: number;
  messages: AIConversationMessage[];
}

export interface AIConversationSummary {
  id: string;
  providerId: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  messageCount: number;
}

export interface AIUsage {
  requests: number;
  inputTokens: number;
  outputTokens: number;
}

export type AgentTaskStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled' | 'outcome_unknown';
export type AgentAttemptStatus = 'PENDING' | 'SUBMITTED' | 'SUCCEEDED' | 'FAILED' | 'OUTCOME_UNKNOWN' | 'CANCELLED';
export type AgentWorkflow =
  | 'explore'
  | 'plan'
  | 'requirements'
  | 'implement'
  | 'investigate'
  | 'test'
  | 'review'
  | 'document';
export type AgentActionStatus =
  | 'PROPOSED'
  | 'APPROVED'
  | 'REJECTED'
  | 'RUNNING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED'
  | 'OUTCOME_UNKNOWN';

export interface AgentTaskMessage {
  id: string;
  sequence: number;
  role: 'user' | 'assistant';
  content: string;
  provider_id: string | null;
  model_id: string | null;
  attempt_id: string | null;
  workflow: AgentWorkflow;
  context: string;
  created_at: string;
}

export interface AgentTaskAction {
  id: string;
  task_id: string;
  message_id: string;
  kind: 'file_changes' | 'command';
  status: AgentActionStatus;
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface AgentCommandReview {
  command: string;
  cwd: string;
  reason: string;
  classifications: string[];
  script: { path: string; name: string; contents: string } | null;
}

export interface AgentCommandEvent {
  executionId: string;
  taskId: string;
  actionId: string;
  type: 'data' | 'exit' | 'error';
  stream?: 'stdout' | 'stderr' | 'system';
  data?: string;
  status?: 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'OUTCOME_UNKNOWN';
  exitCode?: number | null;
}

export interface AgentProviderAttempt {
  request_id: string;
  provider_id: string;
  model_id: string;
  status: AgentAttemptStatus;
  retry_of_request_id: string | null;
  error_code: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgentTaskEvent {
  id: number;
  task_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface AgentTaskSummary {
  id: string;
  title: string;
  workspace_id: string;
  status: AgentTaskStatus;
  created_at: string;
  updated_at: string;
  latest_model_id: string | null;
  latest_provider_id: string | null;
  latest_attempt_status: AgentAttemptStatus | null;
}

export interface AgentTask extends AgentTaskSummary {
  context: string;
  messages: AgentTaskMessage[];
  attempts: AgentProviderAttempt[];
  actions: AgentTaskAction[];
}

export type AIStreamEvent =
  | { requestId: string; type: 'delta'; conversationId: string; text: string }
  | { requestId: string; type: 'complete'; conversationId: string; usage: { inputTokens: number; outputTokens: number } | null }
  | { requestId: string; type: 'error'; code: string; message: string };

export type OrbitLspLanguage = 'typescript' | 'python';
export type OrbitLspStatusState =
  | 'stopped'
  | 'checking'
  | 'awaiting-trust'
  | 'awaiting-approval'
  | 'blocked'
  | 'starting'
  | 'ready'
  | 'stopping'
  | 'error';

export interface OrbitLspStatus {
  language: OrbitLspLanguage;
  state: OrbitLspStatusState;
  message: string;
  serverName?: string;
  workspaceRoot?: string;
}

export type OrbitLspEvent =
  | { type: 'status'; status: OrbitLspStatus }
  | {
      type: 'diagnostics';
      language: OrbitLspLanguage;
      relativePath: string;
      uri: string;
      version: number;
      diagnostics: unknown[];
    }
  | { type: 'log'; language: OrbitLspLanguage; message: string }
  | { type: 'progress'; language: OrbitLspLanguage; value: unknown };

export interface OrbitLspRequest {
  method: string;
  params: Record<string, unknown>;
}

export interface OrbitBridge {
  platform: string;
  versions: {
    electron: string;
    chrome: string;
    node: string;
  };
  isAuthConfigured: () => Promise<boolean>;
  getAuthSession: () => Promise<{ user: OrbitAuthUser | null; expiresAt: string | null }>;
  authenticateEmail: (
    mode: 'sign-in' | 'sign-up',
    credentials: { email: string; password: string; name?: string }
  ) => Promise<OrbitAuthWorkflowResult>;
  resendEmailVerificationCode: (email: string) => Promise<void>;
  verifyEmailCode: (email: string, code: string) => Promise<OrbitAuthWorkflowResult>;
  getAppInfo: () => Promise<OrbitAppInfo>;
  readDiagnostics: (limit?: number) => Promise<Array<{ at: string; event: string; payload: Record<string, unknown> }>>;
  readProjectMemory: () => Promise<string[]>;
  addProjectMemory: (entry: string) => Promise<string[]>;
  clearProjectMemory: () => Promise<string[]>;
  openWorkspace: () => Promise<OrbitWorkspace | null>;
  openRecentWorkspace: (workspacePath: string) => Promise<OrbitWorkspace>;
  createWorkspace: () => Promise<OrbitWorkspace | null>;
  getProjectTemplates: () => Promise<Array<{ id: string; name: string }>>;
  readProjectConfig: () => Promise<Record<string, unknown>>;
  writeProjectConfig: (config: Record<string, unknown>) => Promise<Record<string, unknown>>;
  listWorkspaceProfiles: () => Promise<Array<Record<string, unknown>>>;
  listExtensions: () => Promise<Array<{ id: string; name: string; version: string; permissions: string[] }>>;
  installExtension: () => Promise<{ id: string; name: string; version: string; permissions: string[] } | null>;
  removeExtension: (extensionId: string) => Promise<{ id: string } | null>;
  closeWorkspace: () => Promise<void>;
  getRecentWorkspaces: () => Promise<OrbitRecentWorkspace[]>;
  getPracticalCatalog: () => Promise<OrbitPracticalCatalog>;
  savePracticalCatalog: (catalog: OrbitPracticalCatalog) => Promise<OrbitPracticalCatalog>;
  importPracticalCatalog: () => Promise<OrbitPracticalCatalog | null>;
  evaluatePractical: (questionId: string, relativePath: string, options?: { mode?: 'visible' | 'all' }) => Promise<OrbitPracticalEvaluation>;
  getPracticalAttempts: () => Promise<OrbitPracticalAttempt[]>;
  getPracticalReport: () => Promise<{ attempts: OrbitPracticalAttempt[]; report: OrbitPracticalReport }>;
  submitPractical: (submission: {
    questionId: string;
    relativePath: string;
    reason: 'confirmed' | 'time-expired';
    durationSeconds: number;
    startedAt?: string;
  }) => Promise<{ attempt: OrbitPracticalAttempt; report: OrbitPracticalReport }>;
  saveWorkspaceSession: (session: OrbitWorkspaceSession) => Promise<void>;
  restoreWorkspaceSession: () => Promise<{
    workspace: OrbitWorkspace;
    session: OrbitWorkspaceSession;
  } | null>;
  getWorkspaceTree: () => Promise<TreeNode[]>;
  getLanguageFiles: () => Promise<Array<{ path: string; content: string }>>;
  getWorkspaceFileUri: (relativePath: string) => Promise<string>;
  startLanguageServer: (language: OrbitLspLanguage) => Promise<OrbitLspStatus>;
  restartLanguageServer: (language: OrbitLspLanguage) => Promise<OrbitLspStatus>;
  stopLanguageServer: (language: OrbitLspLanguage) => Promise<OrbitLspStatus>;
  getLanguageServerStatuses: () => Promise<OrbitLspStatus[]>;
  openLanguageServerDocument: (document: {
    language: OrbitLspLanguage;
    relativePath: string;
    languageId: string;
    text: string;
  }) => Promise<{ handle: string; uri: string; version: number }>;
  changeLanguageServerDocument: (handle: string, text: string) => Promise<{ uri: string; version: number }>;
  saveLanguageServerDocument: (handle: string) => Promise<{ uri: string }>;
  closeLanguageServerDocument: (handle: string) => Promise<boolean>;
  requestLanguageServer: (
    language: OrbitLspLanguage,
    handle: string,
    requestId: string,
    method: string,
    params: Record<string, unknown>
  ) => Promise<unknown>;
  cancelLanguageServerRequest: (requestId: string) => Promise<boolean>;
  onLanguageServerEvent: (callback: (event: OrbitLspEvent) => void) => () => void;
  getProjectContext: (query: string) => Promise<AIContextAttachment>;
  getWorkspaceImage: (relativePath: string) => Promise<WorkspaceImageAttachment>;
  readClipboardText: () => Promise<string>;
  getAIProviders: () => Promise<AIProvider[]>;
  getAIProviderConfigs: () => Promise<AIProviderConfig[]>;
  getAIModels: (providerId: string) => Promise<AIModel[]>;
  setAIProviderConfig: (providerId: string, config: { model: string; baseUrl?: string }) => Promise<void>;
  setAIProviderApiKey: (providerId: string, apiKey: string) => Promise<void>;
  removeAIProviderApiKey: (providerId: string) => Promise<void>;
  getAIConversations: () => Promise<AIConversationSummary[]>;
  getAIConversation: (conversationId: string) => Promise<AIConversation | null>;
  createAIConversation: (providerId: string) => Promise<AIConversation>;
  deleteAIConversation: (conversationId: string) => Promise<void>;
  getAIUsage: () => Promise<AIUsage>;
  sendAIMessage: (requestId: string, message: {
    conversationId: string;
    providerId?: string;
    content?: string;
    attachments?: AIContextAttachment[];
    regenerate?: boolean;
    systemPrompt?: string;
  }) => Promise<void>;
  getAgentTasks: (before?: string) => Promise<AgentTaskSummary[]>;
  getAgentTask: (taskId: string) => Promise<AgentTask>;
  getAgentTaskEvents: (taskId: string, after?: number) => Promise<AgentTaskEvent[]>;
  subscribeAgentTaskEvents: (taskId: string, after?: number) => Promise<void>;
  unsubscribeAgentTaskEvents: (taskId: string) => Promise<void>;
  onAgentTaskEvent: (callback: (event: AgentTaskEvent) => void) => () => void;
  createAgentTask: (submission: {
    requestId: string;
    prompt: string;
    context: string;
    modelId: string;
    workflow: AgentWorkflow;
  }) => Promise<AgentTask>;
  addAgentTaskMessage: (taskId: string, submission: {
    requestId: string;
    content: string;
    modelId: string;
    context: string;
    workflow: AgentWorkflow;
  }) => Promise<AgentTask>;
  approveAgentAction: (taskId: string, actionId: string) => Promise<AgentTaskAction>;
  rejectAgentAction: (taskId: string, actionId: string) => Promise<AgentTaskAction>;
  startAgentAction: (taskId: string, actionId: string) => Promise<AgentTaskAction>;
  finishAgentAction: (
    taskId: string,
    actionId: string,
    result: {
      status: 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'OUTCOME_UNKNOWN';
      exit_code?: number | null;
      stdout?: string;
      stderr?: string;
      detail?: string;
    }
  ) => Promise<AgentTask>;
  applyAgentFileAction: (taskId: string, actionId: string) => Promise<AgentTaskAction>;
  getAgentCommandReview: (taskId: string, actionId: string) => Promise<AgentCommandReview>;
  runAgentCommand: (taskId: string, actionId: string) => Promise<string>;
  cancelAgentCommand: (taskId: string, actionId: string) => Promise<void>;
  onAgentCommandEvent: (callback: (event: AgentCommandEvent) => void) => () => void;
  cancelAgentTask: (taskId: string) => Promise<AgentTask>;
  resumeAgentTask: (taskId: string, requestId: string) => Promise<AgentTask>;
  retryAgentTask: (
    taskId: string,
    previousRequestId: string,
    submission: { requestId: string; modelId: string; confirmRetry: boolean; confirmUnknownOutcome: boolean }
  ) => Promise<AgentTask>;
  deleteAgentTask: (taskId: string) => Promise<void>;
  onAIStreamEvent: (callback: (event: AIStreamEvent) => void) => () => void;
  getGitStatus: () => Promise<OrbitGitStatus>;
  getGitDiff: (relativePath: string, staged: boolean) => Promise<string>;
  gitStage: (paths: string[] | null) => Promise<void>;
  gitUnstage: (paths: string[] | null) => Promise<void>;
  gitCommit: (message: string) => Promise<void>;
  gitCreateBranch: (name: string) => Promise<void>;
  gitSwitchBranch: (name: string) => Promise<void>;
  getGitBranches: () => Promise<string[]>;
  gitPull: () => Promise<void>;
  gitPush: () => Promise<void>;
  getGitHistory: () => Promise<OrbitGitCommit[]>;
  searchWorkspace: (query: string, folder?: string) => Promise<WorkspaceSearchResult[]>;
  createTerminal: (relativeCwd?: string) => Promise<OrbitTerminalSession>;
  selectTerminalWorkingDirectory: () => Promise<{ relativePath: string; path: string } | null>;
  closeTerminal: (id: string) => Promise<void>;
  startTerminal: (id: string) => Promise<string>;
  attachTerminal: (id: string) => void;
  writeTerminal: (id: string, data: string) => void;
  resizeTerminal: (id: string, cols: number, rows: number) => void;
  onTerminalData: (callback: (payload: { id: string; data: string }) => void) => () => void;
  onTerminalExit: (callback: (payload: { id: string; exitCode: number; signal?: number }) => void) => () => void;
  detectRuntimes: () => Promise<Record<string, string | null>>;
  runProgram: (relativePath: string, externalToken?: string) => Promise<OrbitExecution>;
  runNotebookCell: (relativePath: string, kernelId: string, code: string) => Promise<{ executionCount: number; outputs: unknown[] }>;
  stopProgram: (id: string) => Promise<void>;
  writeProgramInput: (id: string, data: string) => void;
  onExecutionData: (callback: (payload: { id: string; stream: 'stdout' | 'stderr' | 'system'; data: string }) => void) => () => void;
  onExecutionExit: (callback: (payload: { id: string; exitCode: number | null; status: 'completed' | 'failed' | 'stopped' | 'error' }) => void) => () => void;
  startDebug: (relativePath: string) => Promise<OrbitDebugSession>;
  stopDebug: (id: string) => Promise<void>;
  sendDebugRequest: (id: string, request: OrbitDapRequest) => Promise<OrbitDapResponse>;
  onDebugEvent: (callback: (payload: { id: string; dapEvent: OrbitDapEvent }) => void) => () => void;
  openWorkspaceFile: () => Promise<{ path: string; content: string } | null>;
  openStandaloneFile: () => Promise<{ path: string; content: string; token: string } | null>;
  createStandaloneFile: () => Promise<{ path: string; token: string } | null>;
  saveStandaloneFile: (token: string, content: string) => Promise<void>;
  saveStandaloneFileAs: (
    suggestedPath: string,
    content: string
  ) => Promise<{ path: string; token: string } | null>;
  readWorkspaceFile: (relativePath: string) => Promise<string>;
  writeWorkspaceFile: (relativePath: string, content: string) => Promise<{ path: string }>;
  applyWorkspaceChanges: (changes: AIWorkspaceChange[]) => Promise<AIWorkspaceChangeResult[]>;
  saveWorkspaceFileAs: (
    suggestedPath: string,
    content: string
  ) => Promise<{ path: string } | null>;
  createWorkspaceFile: (relativePath: string) => Promise<{ path: string }>;
  createWorkspaceFolder: (relativePath: string) => Promise<{ path: string }>;
  renameWorkspaceEntry: (
    oldRelativePath: string,
    newRelativePath: string
  ) => Promise<{ oldPath: string; path: string }>;
  deleteWorkspaceEntry: (relativePath: string) => Promise<{ token: string; path: string }>;
  undoWorkspaceDelete: (token: string) => Promise<{ path: string }>;
  allowWindowClose: () => void;
  windowControl: (action: 'minimize' | 'toggle-maximize' | 'close') => void;
  onWindowStateChange: (callback: (state: { isMaximized: boolean }) => void) => () => void;
  onCloseRequest: (callback: () => void) => () => void;
}

export interface OrbitAuthUser {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  email: string;
  emailVerified: boolean;
  name: string;
  image?: string | null;
}

export interface OrbitAuthWorkflowResult {
  status: 'authenticated' | 'verification-required' | 'no-session' | 'verified';
  user: OrbitAuthUser | null;
}

export interface OrbitPracticalInstitution {
  id: string;
  name: string;
  code: string;
  department: string;
  term: string;
  source: 'configured' | 'imported' | 'bundled';
}

export interface OrbitPracticalTestCase {
  id?: string;
  name: string;
  input: string;
  expectedOutput: string;
  weight?: number;
}

export interface OrbitPracticalCourse {
  id: string;
  title: string;
  code?: string;
  department?: string;
  instructor?: string;
  term?: string;
  credits?: number;
}

export interface OrbitPracticalExamination {
  id: string;
  courseId: string;
  title: string;
  code?: string;
  term?: string;
  durationMinutes?: number;
  totalMarks?: number;
  passPercentage?: number;
  instructions?: string;
  /** Display-only until room access is backed by the service. */
  requiresPassword?: boolean;
}

export interface OrbitPracticalQuestion {
  id: string;
  examinationId: string;
  topic: string;
  title: string;
  level: string;
  language?: string;
  durationMinutes: number;
  marks: number;
  description: string;
  constraints: string[];
  sampleInput: string;
  sampleOutput: string;
  visibleTests: OrbitPracticalTestCase[];
  hiddenTests?: OrbitPracticalTestCase[];
  hiddenTestCount?: number;
  gradingCriteria: string[];
  starterFiles: Array<{ path: string; content: string }>;
}

export interface OrbitPracticalCatalog {
  schemaVersion?: number;
  institution?: OrbitPracticalInstitution;
  courses: OrbitPracticalCourse[];
  examinations: OrbitPracticalExamination[];
  questions: OrbitPracticalQuestion[];
}

export type OrbitPracticalTestStatus =
  | 'passed'
  | 'wrong_answer'
  | 'syntax_error'
  | 'runtime_error'
  | 'timeout'
  | 'output_limit'
  | 'execution_error';

export interface OrbitPracticalTestResult {
  id: string;
  name: string;
  visible: boolean;
  status: OrbitPracticalTestStatus;
  passed: boolean;
  timedOut: boolean;
  outputTruncated: boolean;
  exitCode: number | null;
  durationMs: number;
  weight: number;
  scoreAwarded: number;
  maxScore: number;
  input?: string;
  actualOutput?: string;
  expectedOutput?: string;
  error?: string;
}

export interface OrbitPracticalEvaluation {
  mode: 'visible' | 'all';
  results: OrbitPracticalTestResult[];
  passed: number;
  total: number;
  visiblePassed: number;
  visibleTotal: number;
  hiddenPassed: number;
  hiddenTotal: number;
  hiddenDeferredCount: number;
  score: number;
  maxScore: number;
  visibleScore: number;
  visibleMaxScore: number;
  hiddenScore: number;
  hiddenMaxScore: number;
  totalDurationMs: number;
}

export interface OrbitPracticalAttempt {
  id: string;
  submittedAt: string;
  startedAt?: string;
  durationSeconds: number;
  questionId: string;
  questionTitle: string;
  examinationId: string;
  examinationTitle: string;
  courseId: string;
  courseTitle: string;
  topic: string;
  level: string;
  score: number;
  maxScore: number;
  percentage: number;
  passed: number;
  total: number;
  visiblePassed: number;
  visibleTotal: number;
  hiddenPassed: number;
  hiddenTotal: number;
  reason: 'confirmed' | 'time-expired';
  status: 'graded' | 'partial' | 'ungraded';
  results: OrbitPracticalTestResult[];
  feedback: string[];
}

export interface OrbitPracticalQuestionSummary {
  questionId: string;
  title: string;
  examinationId: string;
  courseId: string;
  topic: string;
  marks: number;
  attemptsCount: number;
  completed: boolean;
  status: 'not_started' | 'attempted' | 'passed';
  bestScore: number | null;
  bestMaxScore: number;
  bestPercentage: number | null;
  latestSubmittedAt: string | null;
}

export interface OrbitPracticalExaminationProgress {
  examinationId: string;
  courseId: string;
  code: string;
  title: string;
  totalQuestions: number;
  attemptedQuestions: number;
  completedQuestions: number;
  earnedMarks: number;
  totalMarks: number;
  percentComplete: number;
  averageScorePercent: number | null;
  completed: boolean;
}

export interface OrbitPracticalCourseProgress {
  courseId: string;
  code: string;
  title: string;
  totalExaminations: number;
  completedExaminations: number;
  totalQuestions: number;
  attemptedQuestions: number;
  completedQuestions: number;
  earnedMarks: number;
  totalMarks: number;
  percentComplete: number;
  averageScorePercent: number | null;
}

export interface OrbitPracticalTopicPerformance {
  topic: string;
  attempts: number;
  averagePercent: number;
  bestPercent: number;
  timeSeconds: number;
  mastery: 'Strong' | 'Developing' | 'Needs focus';
  failedHiddenCount: number;
  timeoutCount: number;
  syntaxErrorCount: number;
}

export interface OrbitPracticalReport {
  overview: {
    totalCourses: number;
    totalExaminations: number;
    completedExaminations: number;
    totalQuestions: number;
    attemptedQuestions: number;
    completedQuestions: number;
    totalAttempts: number;
    averageScorePercent: number | null;
    bestScorePercent: number | null;
    totalTimeSeconds: number;
    timeExpiredCount: number;
  };
  questionSummaries: OrbitPracticalQuestionSummary[];
  examinationProgress: OrbitPracticalExaminationProgress[];
  courseProgress: OrbitPracticalCourseProgress[];
  topicPerformance: OrbitPracticalTopicPerformance[];
  recommendations: string[];
  recentAttempts: OrbitPracticalAttempt[];
}

export interface OrbitWorkspace {
  path: string;
  name: string;
  agentWorkspaceId: string;
  tree: TreeNode[];
}

export interface OrbitRecentWorkspace {
  path: string;
  name: string;
  openedAt: number;
}

export interface OrbitGitChange {
  path: string;
  status: string;
  staged: boolean;
  unstaged: boolean;
  untracked: boolean;
}

export interface OrbitGitStatus {
  root: string;
  branch: string;
  head: string;
  detached: boolean;
  ahead: number;
  behind: number;
  changes: OrbitGitChange[];
}

export interface OrbitGitCommit {
  hash: string;
  shortHash: string;
  subject: string;
  author: string;
  date: string;
}

export interface OrbitDapRequest {
  seq: number;
  type: 'request';
  command: string;
  arguments?: Record<string, unknown>;
}

export interface OrbitDapResponse {
  seq: number;
  type: 'response';
  request_seq: number;
  command: string;
  success: boolean;
  message?: string;
  body: Record<string, unknown>;
}

export interface OrbitDapEvent {
  seq: number;
  type: 'event';
  event: string;
  body?: Record<string, unknown>;
}

export interface OrbitTerminalSession {
  id: string;
  title: string;
  cwd: string;
}

export interface OrbitExecution { id: string; path: string; }
export interface OrbitDebugSession { id: string; path: string; }

export interface OrbitWorkspaceSession {
  workspacePath: string;
  openTabs: string[];
  activeTab: string;
  secondaryTab: string;
  splitOpen: boolean;
}

declare global {
  interface Window {
    orbitBridge?: OrbitBridge;
    getUser: () => Promise<OrbitAuthUser | null>;
    requestAuth: (options?: { provider?: string }) => Promise<void>;
    signOut: () => Promise<void>;
    onAuthenticated: (callback: (user: OrbitAuthUser) => void) => () => void;
    onUserUpdated: (callback: (user: OrbitAuthUser | null) => void) => () => void;
    onAuthError: (callback: (error: { message: string; path: string }) => void) => () => void;
  }
}

export {};
