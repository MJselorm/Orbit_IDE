import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Columns2, Home, MoreHorizontal, PanelBottom, PanelLeftOpen, Save, SaveAll, ShieldCheck, X } from 'lucide-react';
import { DeveloperPanel, type DeveloperPanelView } from './components/DeveloperPanel';
import { CommandPalette } from './components/CommandPalette';
import { FileIcon } from './components/FileIcon';
import { Sidebar } from './components/Sidebar';
import { ActivityBar } from './components/ActivityBar';
import { StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import { PracticalDashboard, type DashboardTab, type PracticalExercise, type PracticalMode } from './components/PracticalDashboard';
import { WelcomeView } from './components/WelcomeView';
import { GoogleAuthPanel } from './components/GoogleAuthPanel';
import { getAuthErrorMessage } from './services/auth-error-message';
import { PracticalQuestionPanel } from './components/PracticalQuestionPanel';
import { PracticalConfirmSubmitModal, PracticalSubmissionResultModal } from './components/PracticalSubmitModal';
import {
  EXAM_LAYOUT_PRESETS,
  clampDeveloperPanelHeight,
  clampQuestionPanelWidth,
  defaultExamLayoutPrefs,
  readExamLayoutPrefs,
  saveExamLayoutPrefs,
  type ExamLayoutPrefs,
  type ExamLayoutPreset
} from './utils/examLayout';
import type {
  AIWorkspaceChange,
  OrbitDapResponse,
  OrbitDebugSession,
  OrbitExecution,
  OrbitAuthUser,
  OrbitLspLanguage,
  OrbitLspStatus,
  OrbitPracticalAttempt,
  OrbitPracticalCatalog,
  OrbitPracticalEvaluation,
  OrbitPracticalReport,
  OrbitRecentWorkspace,
  OrbitTerminalSession,
  OrbitWorkspace,
  OrbitWorkspaceSession
} from './types/bridge';
import type { EditorSelectionContext, SidebarView, TreeNode, WorkspaceFile, WorkspaceSearchResult } from './types/ide';

const WELCOME_TAB_ID = '__welcome__';
const SAMPLE_TAB_ID = '__orbit-sample__.ts';
const AI_SIDEBAR_ENABLED = false;
const AssistantPanel = React.lazy(() =>
  import('./components/AssistantPanel').then(({ AssistantPanel: Panel }) => ({ default: Panel }))
);
const MonacoEditorView = React.lazy(() =>
  import('./components/MonacoEditorView').then(({ MonacoEditorView: Editor }) => ({ default: Editor }))
);
const NotebookEditorView = React.lazy(() =>
  import('./components/NotebookEditorView').then(({ NotebookEditorView: Editor }) => ({ default: Editor }))
);
const SAMPLE_FILE: WorkspaceFile = {
  path: SAMPLE_TAB_ID,
  name: 'welcome.ts',
  crumbs: ['Orbit'],
  lang: 'typescript',
  content: `type Project = { name: string; ready: boolean };

const orbit: Project = { name: 'Orbit', ready: true };

function greet(project: Project) {
  return project.ready ? \`Welcome to \${project.name}\` : 'Preparing workspace…';
}

console.log(greet(orbit));
`,
  savedContent: '',
  loaded: true,
  isDirty: false
};

function languageForFile(name: string): WorkspaceFile['lang'] {
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  const languages: Record<string, WorkspaceFile['lang']> = {
    c: 'c',
    cc: 'cpp',
    cpp: 'cpp',
    css: 'css',
    go: 'go',
    h: 'c',
    hpp: 'cpp',
    html: 'html',
    ipynb: 'json',
    java: 'java',
    js: 'javascript',
    jsx: 'javascriptreact',
    json: 'json',
    md: 'markdown',
    mjs: 'javascript',
    py: 'python',
    rs: 'rust',
    sh: 'shell',
    sql: 'sql',
    toml: 'ini',
    ts: 'typescript',
    tsx: 'typescriptreact',
    xml: 'xml',
    yaml: 'yaml',
    yml: 'yaml'
  };
  return languages[extension] ?? 'plaintext';
}

function filesFromTree(
  nodes: TreeNode[],
  existing: Record<string, WorkspaceFile> = {},
  parentCrumbs: string[] = []
): Record<string, WorkspaceFile> {
  const files: Record<string, WorkspaceFile> = {};
  for (const node of nodes) {
    if (node.type === 'folder') {
      Object.assign(files, filesFromTree(node.children ?? [], existing, [...parentCrumbs, node.name]));
      continue;
    }

    const name = node.path.split('/').pop() ?? node.path;
    const previous = existing[node.path];
    files[node.path] = {
      path: node.path,
      name,
      crumbs: parentCrumbs,
      lang: languageForFile(name),
      content: previous?.content ?? '',
      diskBacked: true,
      loaded: previous?.loaded ?? false,
      savedContent: previous?.savedContent ?? '',
      isDirty: previous?.isDirty ?? false
    };
  }
  return files;
}

type ActiveWorkspace = OrbitWorkspace & { id: string };

type AuthenticatedUserProfile = Pick<OrbitAuthUser, 'name' | 'email' | 'role'>;
type RequiredAccountRole = 'student' | 'lecturer';
type AuthGateState = 'loading' | 'unconfigured' | 'error' | 'login' | 'authenticated';

const AuthGate: React.FC = () => {
  const [gateState, setGateState] = useState<AuthGateState>('loading');
  const [authUser, setAuthUser] = useState<OrbitAuthUser | null>(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null);
  const [sessionPersistenceAvailable, setSessionPersistenceAvailable] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [requiredRole, setRequiredRole] = useState<RequiredAccountRole>('student');
  const [requiredFeature, setRequiredFeature] = useState('advanced learning tools');

  const refreshSession = useCallback(async () => {
    setSessionError(null);
    const bridge = window.orbitBridge;
    if (!bridge) {
      setAuthUser(null);
      setSessionExpiresAt(null);
      setSessionPersistenceAvailable(false);
      setGateState('unconfigured');
      return;
    }
    try {
      if (!(await bridge.isAuthConfigured())) {
        setAuthUser(null);
        setSessionExpiresAt(null);
        setSessionPersistenceAvailable(false);
        setGateState('unconfigured');
        return;
      }
      const session = await bridge.getAuthSession();
      setAuthUser(session.user);
      setSessionExpiresAt(session.expiresAt);
      setSessionPersistenceAvailable(session.persistenceAvailable);
      setGateState(session.user ? 'authenticated' : 'login');
    } catch (error) {
      setAuthUser(null);
      setSessionExpiresAt(null);
      setSessionPersistenceAvailable(false);
      setSessionError(getAuthErrorMessage(error, 'Unable to validate your Orbit session.'));
      setGateState('error');
    }
  }, []);

  const openAuthPrompt = useCallback(() => {
    setRequiredRole('student');
    setRequiredFeature('advanced learning tools');
    setAuthPromptOpen(true);
    void refreshSession();
  }, [refreshSession]);

  const requestAccountAccess = useCallback((role: RequiredAccountRole, feature: string) => {
    setRequiredRole(role);
    setRequiredFeature(feature);
    setAuthPromptOpen(true);
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge) {
      setGateState('unconfigured');
      return;
    }
    const revalidate = () => {
      if (document.visibilityState !== 'visible') return;
      void refreshSession();
    };
    const stopOAuthCallback = bridge.onGoogleAuthCallback((result) => {
      if (result.success) {
        setSessionError(null);
        void refreshSession();
      } else {
        setSessionError(result.error ?? 'Google sign-in could not be completed.');
      }
    });
    void refreshSession();
    window.addEventListener('focus', revalidate);
    document.addEventListener('visibilitychange', revalidate);
    return () => {
      stopOAuthCallback();
      window.removeEventListener('focus', revalidate);
      document.removeEventListener('visibilitychange', revalidate);
    };
  }, [refreshSession]);

  useEffect(() => {
    if (gateState === 'authenticated') setAuthPromptOpen(false);
  }, [gateState]);

  useEffect(() => {
    if (!sessionExpiresAt) return;
    const expiresAt = Date.parse(sessionExpiresAt);
    if (!Number.isFinite(expiresAt)) return;
    const delay = Math.max(0, expiresAt - Date.now() + 1000);
    const timer = window.setTimeout(() => void refreshSession(), Math.min(delay, 2_147_000_000));
    return () => window.clearTimeout(timer);
  }, [refreshSession, sessionExpiresAt]);

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await window.orbitBridge?.signOut();
      await refreshSession();
    } catch (error) {
      setLogoutError(getAuthErrorMessage(error, 'Unable to sign out. Please try again.'));
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <>
      <AuthenticatedIDE
        authUser={authUser}
        onRequireAuth={openAuthPrompt}
        onRequestAccountAccess={requestAccountAccess}
        onLogout={() => void handleLogout()}
        logoutError={logoutError}
        loggingOut={loggingOut}
      />
      {authPromptOpen && (
        <main className="auth-gate" role="dialog" aria-modal="true" aria-label="Sign in required">
          <button
            type="button"
            className="auth-gate-close"
            aria-label="Close sign-in dialog"
            onClick={() => setAuthPromptOpen(false)}
          >
            <X size={18} aria-hidden="true" />
          </button>
          <p className="auth-gate-reason">
            {requiredRole === 'lecturer'
              ? `A lecturer account is required for ${requiredFeature}. Your current IDE work will stay open.`
              : `Sign in or create an account to use ${requiredFeature}. Your current IDE work will stay open.`}
          </p>
          {gateState === 'unconfigured' ? (
            <AuthConfigurationError />
          ) : gateState === 'error' ? (
            <section className="auth-gate-status" role="alert">
              <ShieldCheck size={22} aria-hidden="true" />
              <h1>Unable to verify your session</h1>
              <p>{sessionError ?? 'Orbit authentication could not be reached.'}</p>
              <button type="button" className="welcome-auth-submit" onClick={() => void refreshSession()}>
                Retry session check
              </button>
            </section>
          ) : gateState === 'loading' ? (
            <div className="auth-gate-status" role="status" aria-live="polite">
              <span className="auth-gate-spinner" aria-hidden="true" />
              <p>Checking your Orbit session…</p>
            </div>
          ) : (
            <GoogleAuthPanel
              featureLabel={requiredFeature}
              sessionPersistenceAvailable={sessionPersistenceAvailable}
              authError={sessionError}
            />
          )}
          <button type="button" className="welcome-auth-resend auth-gate-return" onClick={() => setAuthPromptOpen(false)}>
            Back to IDE
          </button>
        </main>
      )}
    </>
  );
};

function AuthConfigurationError() {
  return (
    <section className="auth-gate-status" role="alert">
      <ShieldCheck size={22} aria-hidden="true" />
      <h1>Orbit authentication is not configured</h1>
      <p>Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the local auth environment file, then restart Orbit.</p>
    </section>
  );
}

const AuthenticatedIDE: React.FC<{
  authUser: AuthenticatedUserProfile | null;
  onRequireAuth: () => void;
  onRequestAccountAccess: (role: RequiredAccountRole, feature: string) => void;
  onLogout: () => void;
  logoutError: string | null;
  loggingOut: boolean;
}> = ({ authUser, onRequireAuth, onRequestAccountAccess, onLogout, logoutError, loggingOut }) => {
  const [workspace, setWorkspace] = useState<ActiveWorkspace | null>(null);
  const [recentWorkspaces, setRecentWorkspaces] = useState<OrbitRecentWorkspace[]>([]);
  const [practicalCatalog, setPracticalCatalog] = useState<OrbitPracticalCatalog>({ courses: [], examinations: [], questions: [] });
  const [practicalAttempts, setPracticalAttempts] = useState<OrbitPracticalAttempt[]>([]);
  const [practicalReport, setPracticalReport] = useState<OrbitPracticalReport>();
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>('courses');
  const [homeView, setHomeView] = useState<'welcome' | PracticalMode>('welcome');
  const [returnMode, setReturnMode] = useState<PracticalMode>('practice');
  const [files, setFiles] = useState<Record<string, WorkspaceFile>>({});
  const [editorSelection, setEditorSelection] = useState<EditorSelectionContext | null>(null);
  const [view, setView] = useState<SidebarView>('explorer');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(250);
  const [projectExpanded, setProjectExpanded] = useState(true);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [undoDeleteEntries, setUndoDeleteEntries] = useState<Array<{
    token: string;
    files: Record<string, WorkspaceFile>;
    openTabs: string[];
    activeTab: string;
    secondaryTab: string;
    expandedFolders: Set<string>;
  }>>([]);
  const [openTabs, setOpenTabs] = useState<string[]>([WELCOME_TAB_ID]);
  const [activeTab, setActiveTab] = useState(WELCOME_TAB_ID);
  const [secondaryTab, setSecondaryTab] = useState(WELCOME_TAB_ID);
  const [splitOpen, setSplitOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<'primary' | 'secondary'>('primary');
  const [targetLine, setTargetLine] = useState<number | undefined>();
  const [cursorPos, setCursorPos] = useState({ line: 1, column: 1 });
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [minimap, setMinimap] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFolder, setSearchFolder] = useState('');
  const [searchResults, setSearchResults] = useState<WorkspaceSearchResult[]>([]);
  const [searchMessage, setSearchMessage] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [toast, setToast] = useState('');
  const [resizingSidebar, setResizingSidebar] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantWidth, setAssistantWidth] = useState(380);
  const [activePractical, setActivePractical] = useState<PracticalExercise | null>(null);
  const [examTimeRemaining, setExamTimeRemaining] = useState<number | null>(null);
  const [examStartedAt, setExamStartedAt] = useState<string | null>(null);
  const [examInitialDuration, setExamInitialDuration] = useState<number>(0);
  const [practicalResult, setPracticalResult] = useState<OrbitPracticalEvaluation>();
  const [evaluatingPractical, setEvaluatingPractical] = useState(false);
  const [submittingPractical, setSubmittingPractical] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submissionSummaryAttempt, setSubmissionSummaryAttempt] = useState<OrbitPracticalAttempt | null>(null);
  const [submittedQuestionIds, setSubmittedQuestionIds] = useState<Set<string>>(() => new Set());
  const [examLayout, setExamLayout] = useState<ExamLayoutPrefs>(() => readExamLayoutPrefs());
  const [resizingQuestionPanel, setResizingQuestionPanel] = useState(false);
  const expiredPracticalRef = useRef(false);
  const [developerPanelOpen, setDeveloperPanelOpen] = useState(false);
  const [developerPanelView, setDeveloperPanelView] = useState<DeveloperPanelView>('terminal');
  const [developerPanelHeight, setDeveloperPanelHeight] = useState(220);
  const [resizingDeveloperPanel, setResizingDeveloperPanel] = useState(false);
  const [splitTerminal, setSplitTerminal] = useState(false);
  const [terminalSessions, setTerminalSessions] = useState<OrbitTerminalSession[]>([]);
  const [activeTerminalId, setActiveTerminalId] = useState<string>();
  const [terminalWorkingDirectory, setTerminalWorkingDirectory] = useState('');
  const [runtimes, setRuntimes] = useState<Record<string, string | null>>({});
  const [executionOutput, setExecutionOutput] = useState('');
  const [runningExecution, setRunningExecution] = useState<OrbitExecution>();
  const executionStartedAt = useRef<number | null>(null);
  const [diagnosticCount, setDiagnosticCount] = useState(0);
  const [languageServerStatuses, setLanguageServerStatuses] = useState<OrbitLspStatus[]>([]);
  const [debugSession, setDebugSession] = useState<OrbitDebugSession>();
  const [debugOutput, setDebugOutput] = useState('');
  const [breakpointsByPath, setBreakpointsByPath] = useState<Record<string, number[]>>({});
  const [debugStopped, setDebugStopped] = useState(false);
  const [debugVariables, setDebugVariables] = useState<Array<{ scope: string; name: string; value: string; type?: string }>>([]);
  const debugRequestSequence = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const approvedCloseRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2200);
  }, []);

  const requireAuth = useCallback((role: RequiredAccountRole = 'student', feature = 'Practice Mode') => {
    if (!authUser) {
      onRequestAccountAccess(role, feature);
      return false;
    }
    if (role === 'lecturer' && !['lecturer', 'administrator'].includes(authUser.role)) {
      showToast('Lecturer access is required for this feature.');
      return false;
    }
    return true;
  }, [authUser, onRequestAccountAccess, showToast]);

  const visibleTab = activeGroup === 'primary' ? activeTab : secondaryTab;
  const activeFile = visibleTab === WELCOME_TAB_ID ? undefined : files[visibleTab];
  const activeLspLanguage: OrbitLspLanguage | undefined =
    activeFile?.diskBacked && activeFile.lang === 'python'
      ? 'python'
      : activeFile?.diskBacked && ['typescript', 'typescriptreact', 'javascript', 'javascriptreact'].includes(activeFile.lang)
        ? 'typescript'
        : undefined;
  const primaryFile = activeTab === WELCOME_TAB_ID ? undefined : files[activeTab];
  const secondaryFile = secondaryTab === WELCOME_TAB_ID ? undefined : files[secondaryTab];
  const dirtyFiles = Object.values(files).filter((file) => file.isDirty);
  const languageWorkspaceFiles = useMemo(() => Object.values(files), [files]);

  useEffect(() => {
    setEditorSelection(null);
  }, [activeFile?.path]);

  const refreshPracticalReport = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge?.getPracticalReport) return;
    try {
      const payload = await bridge.getPracticalReport();
      setPracticalAttempts(payload.attempts);
      setPracticalReport(payload.report);
    } catch {
      // Keep existing report state if refresh fails transiently.
    }
  }, []);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge || !authUser) {
      setPracticalCatalog({ courses: [], examinations: [], questions: [] });
      setPracticalAttempts([]);
      setPracticalReport(undefined);
      return;
    }
    void bridge.getPracticalCatalog()
      .then((catalog) => {
        setPracticalCatalog(catalog);
        return refreshPracticalReport();
      })
      .catch((error: unknown) =>
        showToast(error instanceof Error ? error.message : 'Unable to load practical catalog.')
      );
  }, [authUser, refreshPracticalReport, showToast]);

  useEffect(() => {
    saveExamLayoutPrefs(examLayout);
  }, [examLayout]);

  useEffect(() => {
    if (!resizingQuestionPanel) return;
    const onMouseMove = (event: MouseEvent) => {
      const offset = 48 + (sidebarOpen ? sidebarWidth : 0);
      const nextWidth = clampQuestionPanelWidth(
        event.clientX - offset,
        window.innerWidth,
        sidebarOpen ? sidebarWidth : 0
      );
      setExamLayout((prev) => ({ ...prev, questionPanelWidth: nextWidth }));
    };
    const onMouseUp = () => setResizingQuestionPanel(false);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [resizingQuestionPanel, sidebarOpen, sidebarWidth]);

  useEffect(() => {
    const onResize = () => {
      setExamLayout((prev) => {
        const nextWidth = clampQuestionPanelWidth(prev.questionPanelWidth, window.innerWidth, sidebarOpen ? sidebarWidth : 0);
        const nextHeight = clampDeveloperPanelHeight(prev.developerPanelHeight, window.innerHeight);
        if (nextWidth === prev.questionPanelWidth && nextHeight === prev.developerPanelHeight) return prev;
        return { ...prev, questionPanelWidth: nextWidth, developerPanelHeight: nextHeight };
      });
      setDeveloperPanelHeight((prev) => clampDeveloperPanelHeight(prev, window.innerHeight));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [sidebarOpen, sidebarWidth]);

  const confirmDiscardUnsaved = useCallback(
    (action: string) => {
      const dirty = Object.values(files).filter((file) => file.isDirty);
      if (dirty.length === 0) return true;
      const names = dirty.slice(0, 4).map((file) => file.name).join(', ');
      const remaining = dirty.length > 4 ? ` and ${dirty.length - 4} more` : '';
      return window.confirm(
        `Unsaved changes in ${names}${remaining}. Discard them before ${action}?`
      );
    },
    [files]
  );

  useEffect(() => {
    document.body.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    let active = true;
    void bridge.getLanguageServerStatuses()
      .then((statuses) => { if (active) setLanguageServerStatuses(statuses); })
      .catch((error: unknown) => showToast(error instanceof Error ? error.message : String(error)));
    const unsubscribe = bridge.onLanguageServerEvent((event) => {
      if (event.type !== 'status') return;
      setLanguageServerStatuses((previous) => [
        ...previous.filter((status) => status.language !== event.status.language),
        event.status
      ]);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [showToast]);

  const restartLanguageServer = useCallback(async (language: OrbitLspLanguage) => {
    const bridge = window.orbitBridge;
    if (!bridge) {
      showToast('Language servers are available only in the Orbit desktop app.');
      return;
    }
    try {
      const status = await bridge.restartLanguageServer(language);
      setLanguageServerStatuses((previous) => [
        ...previous.filter((item) => item.language !== language),
        status
      ]);
      if (status.state !== 'ready') showToast(status.message);
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error));
    }
  }, [showToast]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    return bridge.onTerminalExit(({ id, exitCode }) => {
      setTerminalSessions((previous) => {
        const next = previous.filter((session) => session.id !== id);
        if (next.length !== previous.length) {
          setActiveTerminalId((active) => active === id ? next.at(-1)?.id : active);
          showToast(`Terminal exited with code ${exitCode}.`);
        }
        return next;
      });
    });
  }, [showToast]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge) { setRuntimes({}); return; }
    void bridge.detectRuntimes().then(setRuntimes).catch(() => setRuntimes({}));
  }, []);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge || !workspace) return;
    void bridge.getLanguageFiles().then((sources) => {
      setFiles((previous) => {
        const next = { ...previous };
        sources.forEach(({ path, content }) => {
          if (!next[path] || next[path].isDirty) return;
          next[path] = { ...next[path], content, savedContent: content, loaded: true, isDirty: false };
        });
        return next;
      });
    }).catch(() => {});
  }, [workspace?.id]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    const offData = bridge.onExecutionData(({ id, stream, data }) => {
      if (id === runningExecution?.id) setExecutionOutput((previous) => previous + data);
    });
    const offExit = bridge.onExecutionExit(({ id, exitCode, status }) => {
      if (id !== runningExecution?.id) return;
      const duration = executionStartedAt.current === null ? '' : ` in ${((Date.now() - executionStartedAt.current) / 1000).toFixed(2)}s`;
      setExecutionOutput((previous) => `${previous}\r\n[${status}${exitCode === null ? '' : `: exit code ${exitCode}`}${duration}]\r\n`);
      executionStartedAt.current = null;
      setRunningExecution(undefined);
    });
    return () => { offData(); offExit(); };
  }, [runningExecution?.id]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    const unsubscribe = bridge.onDebugEvent(({ id, dapEvent }) => {
      if (id !== debugSession?.id) return;
      const body = dapEvent.body ?? {};
      if (dapEvent.event === 'output') {
        setDebugOutput((previous) => previous + String(body.output ?? ''));
      } else if (dapEvent.event === 'stopped') {
        setDebugStopped(true);
        setDebugVariables([]);
        setDebugOutput((previous) => `${previous}\r\n[paused: ${String(body.reason ?? 'breakpoint')}]\r\n`);
      } else if (dapEvent.event === 'continued') {
        setDebugStopped(false);
      } else if (dapEvent.event === 'terminated') {
        setDebugOutput((previous) => `${previous}\r\n[debuggee terminated]\r\n`);
        setDebugSession(undefined);
        setDebugStopped(false);
      }
    });
    return unsubscribe;
  }, [debugSession?.id]);

  useEffect(() => {
    if (dirtyFiles.length === 0) return;
    const warnBeforeClose = (event: BeforeUnloadEvent) => {
      if (approvedCloseRef.current) return;
      event.preventDefault();
      event.returnValue = 'You have unsaved changes.';
    };
    window.addEventListener('beforeunload', warnBeforeClose);
    return () => window.removeEventListener('beforeunload', warnBeforeClose);
  }, [dirtyFiles.length]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    let handlingClose = false;
    return bridge.onCloseRequest(() => {
      if (handlingClose) return;
      handlingClose = true;
      if (confirmDiscardUnsaved('closing Orbit')) {
        approvedCloseRef.current = true;
        bridge.allowWindowClose();
      }
      handlingClose = false;
    });
  }, [confirmDiscardUnsaved]);

  useEffect(() => {
    if (!resizingSidebar) return;
    const onMouseMove = (event: MouseEvent) => {
      setSidebarWidth(Math.max(180, Math.min(440, event.clientX)));
    };
    const onMouseUp = () => setResizingSidebar(false);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [resizingSidebar]);

  useEffect(() => {
    if (!resizingDeveloperPanel) return;
    const onMouseMove = (event: MouseEvent) => {
      setDeveloperPanelHeight(Math.max(120, Math.min(420, window.innerHeight - event.clientY - 22)));
    };
    const onMouseUp = () => setResizingDeveloperPanel(false);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [resizingDeveloperPanel]);

  const openFile = useCallback(
    async (relativePath: string, line?: number, group = activeGroup) => {
      let file = files[relativePath];
      if (!file) return;
      if (!file.loaded) {
        const bridge = window.orbitBridge;
        if (!bridge) {
          showToast('Open files in the Orbit desktop app.');
          return;
        }
        try {
          const content = await bridge.readWorkspaceFile(relativePath);
          file = {
            ...file,
            content,
            savedContent: content,
            loaded: true,
            isDirty: false
          };
          setFiles((previous) => ({ ...previous, [relativePath]: file }));
        } catch (error) {
          showToast(error instanceof Error ? error.message : 'Unable to open file.');
          return;
        }
      }

      setOpenTabs((previous) =>
        previous.includes(relativePath) ? previous : [...previous, relativePath]
      );
      if (group === 'secondary' && splitOpen) {
        setActiveGroup('secondary');
        setSecondaryTab(relativePath);
      } else {
        setActiveGroup('primary');
        setActiveTab(relativePath);
      }
      setTargetLine(line);
      setCursorPos({ line: line ?? 1, column: 1 });
    },
    [activeGroup, files, showToast, splitOpen]
  );

  const showWelcome = useCallback(() => {
    setOpenTabs((previous) =>
      previous.includes(WELCOME_TAB_ID) ? previous : [...previous, WELCOME_TAB_ID]
    );
    if (activeGroup === 'secondary' && splitOpen) {
      setSecondaryTab(WELCOME_TAB_ID);
    } else {
      setActiveTab(WELCOME_TAB_ID);
    }
  }, [activeGroup, splitOpen]);

  const openSampleEditor = useCallback(() => {
    setFiles((previous) => ({ ...previous, [SAMPLE_TAB_ID]: SAMPLE_FILE }));
    setOpenTabs((previous) => previous.includes(SAMPLE_TAB_ID) ? previous : [...previous, SAMPLE_TAB_ID]);
    setActiveGroup('primary');
    setActiveTab(SAMPLE_TAB_ID);
    setTargetLine(undefined);
  }, []);

  const closeTab = useCallback(
    (relativePath: string) => {
      const file = files[relativePath];
      if (
        file?.isDirty &&
        !window.confirm(`Discard unsaved changes to ${file.name}?`)
      ) {
        return;
      }
      const index = openTabs.indexOf(relativePath);
      const remaining = openTabs.filter((tab) => tab !== relativePath);
      if (activeTab === relativePath) {
        if (remaining.length === 0) {
          remaining.push(WELCOME_TAB_ID);
        }
        setActiveTab(remaining[Math.min(Math.max(index, 0), remaining.length - 1)]);
      }
      if (secondaryTab === relativePath) {
        setSecondaryTab(remaining[Math.min(Math.max(index, 0), remaining.length - 1)] ?? WELCOME_TAB_ID);
      }
      setOpenTabs(remaining);
    },
    [activeTab, files, openTabs, secondaryTab]
  );

  const activateWorkspace = useCallback((selected: OrbitWorkspace, session?: OrbitWorkspaceSession) => {
    const nextFiles = filesFromTree(selected.tree);
    const validTabs = (session?.openTabs ?? [WELCOME_TAB_ID]).filter(
      (tab) => tab === WELCOME_TAB_ID || Boolean(nextFiles[tab])
    );
    const tabs = validTabs.length ? validTabs : [WELCOME_TAB_ID];
    const preferredTab = session?.activeTab && tabs.includes(session.activeTab)
      ? session.activeTab
      : tabs[0];
    const preferredSecondary = session?.secondaryTab && tabs.includes(session.secondaryTab)
      ? session.secondaryTab
      : preferredTab;
    setWorkspace({ ...selected, id: `workspace-${Date.now()}` });
    setFiles(nextFiles);
    setUndoDeleteEntries([]);
    setExpandedFolders(new Set(selected.tree.filter((node) => node.type === 'folder').map((node) => node.id)));
    setProjectExpanded(true);
    setOpenTabs(tabs);
    setActiveTab(preferredTab);
    setSecondaryTab(preferredSecondary);
    setSplitOpen(Boolean(session?.splitOpen));
    setActiveGroup('primary');
    setView('explorer');
    setTerminalWorkingDirectory('');
  }, []);

  const restoreOpenTabContents = useCallback(async (tabs: string[]) => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    const contents = await Promise.all(tabs.filter((tab) => tab !== WELCOME_TAB_ID).map(async (tab) => {
      try {
        return [tab, await bridge.readWorkspaceFile(tab)] as const;
      } catch {
        return null;
      }
    }));
    setFiles((previous) => {
      const next = { ...previous };
      contents.forEach((entry) => {
        if (!entry || !next[entry[0]]) return;
        next[entry[0]] = { ...next[entry[0]], content: entry[1], savedContent: entry[1], loaded: true, isDirty: false };
      });
      return next;
    });
  }, []);

  const refreshWorkspaceAfterBranchChange = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge || !workspace) return;
    const session = { workspacePath: workspace.path, openTabs, activeTab, secondaryTab, splitOpen };
    const selected = await bridge.openRecentWorkspace(workspace.path);
    activateWorkspace(selected, session);
    await restoreOpenTabContents(session.openTabs);
  }, [activateWorkspace, activeTab, openTabs, restoreOpenTabContents, secondaryTab, splitOpen, workspace]);

  const closeAllTerminals = useCallback(() => {
    const bridge = window.orbitBridge;
    terminalSessions.forEach((session) => void bridge?.closeTerminal(session.id));
    setTerminalSessions([]);
    setActiveTerminalId(undefined);
    setTerminalWorkingDirectory('');
  }, [terminalSessions]);

  const refreshRecentWorkspaces = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    setRecentWorkspaces(await bridge.getRecentWorkspaces());
  }, []);

  const openWorkspace = useCallback(async () => {
    if (!confirmDiscardUnsaved('opening another workspace')) return;
    const bridge = window.orbitBridge;
    if (!bridge) {
      showToast('Workspace folders can be opened in the Orbit desktop app.');
      return;
    }
    try {
      const selected = await bridge.openWorkspace();
      if (!selected) return;
      closeAllTerminals();
      activateWorkspace(selected);
      await refreshRecentWorkspaces();
      showToast(`Opened ${selected.name}`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to open workspace.');
    }
  }, [activateWorkspace, closeAllTerminals, confirmDiscardUnsaved, refreshRecentWorkspaces, showToast]);

  const createWorkspace = useCallback(async () => {
    if (!confirmDiscardUnsaved('creating another workspace')) return;
    const bridge = window.orbitBridge;
    if (!bridge) return;
    try {
      const created = await bridge.createWorkspace();
      if (!created) return;
      closeAllTerminals();
      activateWorkspace(created);
      await refreshRecentWorkspaces();
      showToast(`Created ${created.name}`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to create workspace.');
    }
  }, [activateWorkspace, closeAllTerminals, confirmDiscardUnsaved, refreshRecentWorkspaces, showToast]);

  const openRecentWorkspace = useCallback(async (workspacePath: string) => {
    if (!confirmDiscardUnsaved('switching workspaces')) return;
    const bridge = window.orbitBridge;
    if (!bridge) return;
    try {
      const selected = await bridge.openRecentWorkspace(workspacePath);
      closeAllTerminals();
      activateWorkspace(selected);
      await refreshRecentWorkspaces();
      showToast(`Opened ${selected.name}`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to open workspace.');
      await refreshRecentWorkspaces();
    }
  }, [activateWorkspace, closeAllTerminals, confirmDiscardUnsaved, refreshRecentWorkspaces, showToast]);

  const closeWorkspace = useCallback(async () => {
    if (!confirmDiscardUnsaved('closing the workspace')) return;
    const bridge = window.orbitBridge;
    if (!bridge) return;
    await bridge.closeWorkspace();
    setTerminalSessions([]);
    setActiveTerminalId(undefined);
    setTerminalWorkingDirectory('');
    setWorkspace(null);
    setFiles({});
    setOpenTabs([WELCOME_TAB_ID]);
    setActiveTab(WELCOME_TAB_ID);
    setSecondaryTab(WELCOME_TAB_ID);
    setSplitOpen(false);
    setActiveGroup('primary');
    showToast('Workspace closed');
  }, [confirmDiscardUnsaved, showToast]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    void (async () => {
      try {
        await refreshRecentWorkspaces();
        const restored = await bridge.restoreWorkspaceSession();
        if (restored) {
          const dashboardSession = {
            ...restored.session,
            openTabs: restored.session.openTabs.includes(WELCOME_TAB_ID)
              ? restored.session.openTabs
              : [...restored.session.openTabs, WELCOME_TAB_ID],
            activeTab: WELCOME_TAB_ID,
            secondaryTab: WELCOME_TAB_ID,
            splitOpen: false
          };
          activateWorkspace(restored.workspace, dashboardSession);
          await restoreOpenTabContents(restored.session.openTabs);
          showToast(`Restored ${restored.workspace.name}`);
        }
      } catch (error) {
        showToast(`Could not restore the previous workspace: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    })();
  }, [activateWorkspace, refreshRecentWorkspaces, restoreOpenTabContents, showToast]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge || !workspace) return;
    void bridge.saveWorkspaceSession({ workspacePath: workspace.path, openTabs, activeTab, secondaryTab, splitOpen });
  }, [activeTab, openTabs, secondaryTab, splitOpen, workspace]);

  const openFilePicker = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge) {
      showToast('Opening files requires the Orbit desktop app.');
      return;
    }
    try {
      if (!workspace) {
        const selected = await bridge.openStandaloneFile();
        if (!selected) return;
        const existing = Object.values(files).find((file) => file.externalPath === selected.path);
        const fileId = existing?.path ?? `external:${selected.token}`;
        const name = selected.path.split(/[\\/]/).pop() ?? selected.path;
        setFiles((previous) => ({
          ...previous,
          [fileId]: existing ?? {
            path: fileId,
            name,
            crumbs: selected.path.split(/[\\/]/).slice(0, -1),
            lang: languageForFile(name),
            content: selected.content,
            savedContent: selected.content,
            loaded: true,
            externalPath: selected.path,
            externalToken: selected.token,
            isDirty: false
          }
        }));
        setOpenTabs((previous) => previous.includes(fileId) ? previous : [...previous, fileId]);
        if (activeGroup === 'secondary' && splitOpen) setSecondaryTab(fileId);
        else setActiveTab(fileId);
        setTargetLine(undefined);
        return;
      }
      const selected = await bridge.openWorkspaceFile();
      if (!selected) return;
      const existing = files[selected.path];
      if (
        existing?.isDirty &&
        !window.confirm(`Discard unsaved changes to ${existing.name}?`)
      ) {
        return;
      }
      const tree = await bridge.getWorkspaceTree();
      const nextFiles = filesFromTree(tree, files);
      nextFiles[selected.path] = {
        ...(nextFiles[selected.path] ?? {
          path: selected.path,
          name: selected.path.split('/').pop() ?? selected.path,
          crumbs: selected.path.split('/').slice(0, -1),
          lang: languageForFile(selected.path),
          diskBacked: true
        }),
        content: selected.content,
        savedContent: selected.content,
        loaded: true,
        isDirty: false
      };
      setWorkspace((previous) => (previous ? { ...previous, tree } : previous));
      setFiles(nextFiles);
      setOpenTabs((previous) =>
        previous.includes(selected.path) ? previous : [...previous, selected.path]
      );
      if (activeGroup === 'secondary' && splitOpen) {
        setSecondaryTab(selected.path);
      } else {
        setActiveTab(selected.path);
      }
      setTargetLine(undefined);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to open file.');
    }
  }, [activeGroup, files, showToast, splitOpen, workspace]);

  const onContentChange = useCallback((relativePath: string, content: string) => {
    setFiles((previous) => {
      const file = previous[relativePath];
      if (!file || file.content === content) return previous;
      return {
        ...previous,
        [relativePath]: {
          ...file,
          content,
          isDirty: content !== file.savedContent
        }
      };
    });
  }, []);

  const applyAIChanges = useCallback(async (changes: AIWorkspaceChange[]) => {
    const bridge = window.orbitBridge;
    if (!bridge || !workspace) throw new Error('Open a workspace before applying proposed changes.');
    const dirtyPaths = changes
      .filter((change) => files[change.path]?.isDirty)
      .map((change) => change.path);
    if (dirtyPaths.length) {
      throw new Error(`Save or discard unsaved editor changes before applying: ${dirtyPaths.join(', ')}`);
    }

    const applied = await bridge.applyWorkspaceChanges(changes);
    const nextFiles = { ...files };
    for (const change of changes) {
      const name = change.path.split('/').pop() ?? change.path;
      nextFiles[change.path] = {
        ...(nextFiles[change.path] ?? {
          path: change.path,
          name,
          crumbs: change.path.split('/').slice(0, -1),
          lang: languageForFile(name),
          diskBacked: true
        }),
        content: change.content,
        savedContent: change.content,
        loaded: true,
        diskBacked: true,
        isDirty: false
      };
    }
    setFiles(nextFiles);
    const changedPaths = applied.map(({ path }) => path);
    setOpenTabs((previous) => [...new Set([...previous, ...changedPaths])]);
    if (changedPaths.length) setActiveTab(changedPaths[0]);

    try {
      const tree = await bridge.getWorkspaceTree();
      setWorkspace((previous) => (previous ? { ...previous, tree } : previous));
      setFiles(filesFromTree(tree, nextFiles));
    } catch (error) {
      showToast(`Changes were applied, but the workspace tree could not be refreshed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return;
    }
    showToast(`Applied ${applied.length} AI-proposed file change${applied.length === 1 ? '' : 's'}.`);
  }, [files, showToast, workspace]);

  const saveFile = useCallback(async (notify = true) => {
    const file = files[visibleTab];
    if (!file) return;
    if (!file.isDirty) {
      if (notify) showToast('No unsaved changes.');
      return;
    }
    const bridge = window.orbitBridge;
    if (!bridge) {
      showToast('Saving files requires the Orbit desktop app.');
      return;
    }
    try {
      if (file.externalToken) {
        await bridge.saveStandaloneFile(file.externalToken, file.content);
      } else if (workspace) {
        await bridge.writeWorkspaceFile(file.path, file.content);
      } else {
        showToast('Use Save As to choose where to save this file.');
        return;
      }
      setFiles((previous) => ({
        ...previous,
        [file.path]: {
          ...previous[file.path],
          savedContent: file.content,
          isDirty: false
        }
      }));
      if (notify) showToast(`Saved ${file.name}`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to save file.');
    }
  }, [files, showToast, visibleTab, workspace]);

  const saveFileAs = useCallback(async () => {
    const file = files[visibleTab];
    const bridge = window.orbitBridge;
    if (!file || !bridge) {
      showToast('Save As requires an open file.');
      return;
    }
    try {
      if (!workspace) {
        const saved = await bridge.saveStandaloneFileAs(file.externalPath ?? file.name, file.content);
        if (!saved) return;
        const nextId = `external:${saved.token}`;
        const nextFiles = { ...files };
        delete nextFiles[file.path];
        const name = saved.path.split(/[\\/]/).pop() ?? saved.path;
        nextFiles[nextId] = {
          ...file,
          path: nextId,
          name,
          crumbs: saved.path.split(/[\\/]/).slice(0, -1),
          externalPath: saved.path,
          externalToken: saved.token,
          loaded: true,
          isDirty: false,
          savedContent: file.content
        };
        setFiles(nextFiles);
        setOpenTabs((previous) => previous.map((tab) => tab === file.path ? nextId : tab));
        if (activeGroup === 'secondary' && splitOpen) setSecondaryTab(nextId);
        else setActiveTab(nextId);
        showToast(`Saved as ${name}`);
        return;
      }
      const saved = await bridge.saveWorkspaceFileAs(file.path, file.content);
      if (!saved) return;
      const name = saved.path.split('/').pop() ?? saved.path;
      const nextFiles = { ...files };
      delete nextFiles[file.path];
      nextFiles[saved.path] = {
        ...file,
        path: saved.path,
        name,
        crumbs: saved.path.split('/').slice(0, -1),
        content: file.content,
        savedContent: file.content,
        loaded: true,
        isDirty: false
      };
      const tree = await bridge.getWorkspaceTree();
      setWorkspace((previous) => (previous ? { ...previous, tree } : previous));
      setFiles(filesFromTree(tree, nextFiles));
      setOpenTabs((previous) => [
        ...previous.filter((tab) => tab !== file.path && tab !== saved.path),
        saved.path
      ]);
      if (activeGroup === 'secondary' && splitOpen) setSecondaryTab(saved.path);
      else setActiveTab(saved.path);
      showToast(`Saved as ${name}`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to save file as.');
    }
  }, [activeGroup, files, showToast, splitOpen, visibleTab, workspace]);

  const createEntry = useCallback(
    async (kind: 'file' | 'folder', parentPath = '') => {
      const bridge = window.orbitBridge;
      if (!bridge) {
        showToast('Open a workspace folder before creating entries.');
        return;
      }
      if (!workspace) {
        if (kind === 'folder') {
          showToast('Open a workspace folder before creating folders.');
          return;
        }
        try {
          const created = await bridge.createStandaloneFile();
          if (!created) return;
          const fileId = `external:${created.token}`;
          const filename = created.path.split(/[\\/]/).pop() ?? created.path;
          setFiles((previous) => ({
            ...previous,
            [fileId]: {
              path: fileId,
              name: filename,
              crumbs: created.path.split(/[\\/]/).slice(0, -1),
              lang: languageForFile(filename),
              content: '',
              savedContent: '',
              loaded: true,
              externalPath: created.path,
              externalToken: created.token,
              isDirty: false
            }
          }));
          setOpenTabs((previous) => previous.includes(fileId) ? previous : [...previous, fileId]);
          setActiveTab(fileId);
          setActiveGroup('primary');
          showToast(`Created ${filename}`);
        } catch (error) {
          showToast(error instanceof Error ? error.message : 'Unable to create file.');
        }
        return;
      }
      const name = window.prompt(`New ${kind} name`);
      if (!name?.trim()) return;
      const relativePath = [parentPath, name.trim()].filter(Boolean).join('/');
      try {
        if (kind === 'file') {
          await bridge.createWorkspaceFile(relativePath);
        } else {
          await bridge.createWorkspaceFolder(relativePath);
        }
        const tree = await bridge.getWorkspaceTree();
        const nextFiles = filesFromTree(tree, files);
        if (kind === 'file') {
          nextFiles[relativePath] = {
            path: relativePath,
            name: relativePath.split('/').pop() ?? relativePath,
            crumbs: relativePath.split('/').slice(0, -1),
            lang: languageForFile(relativePath),
            content: '',
            savedContent: '',
            loaded: true,
            diskBacked: true,
            isDirty: false
          };
          setOpenTabs((previous) =>
            previous.includes(relativePath) ? previous : [...previous, relativePath]
          );
          if (activeGroup === 'secondary' && splitOpen) {
            setSecondaryTab(relativePath);
          } else {
            setActiveTab(relativePath);
          }
        }
        setWorkspace((previous) => (previous ? { ...previous, tree } : previous));
        setFiles(nextFiles);
        showToast(`Created ${kind} ${name.trim()}`);
      } catch (error) {
        showToast(error instanceof Error ? error.message : `Unable to create ${kind}.`);
      }
    },
    [activeGroup, files, showToast, splitOpen, workspace]
  );

  const renameEntry = useCallback(
    async (oldPath: string) => {
      const bridge = window.orbitBridge;
      if (!bridge || !workspace) return;
      const currentName = oldPath.split('/').pop() ?? oldPath;
      const name = window.prompt('Rename to', currentName);
      if (!name?.trim() || name.trim() === currentName) return;
      const parent = oldPath.split('/').slice(0, -1).join('/');
      const newPath = [parent, name.trim()].filter(Boolean).join('/');
      try {
        await bridge.renameWorkspaceEntry(oldPath, newPath);
        const nextFiles: Record<string, WorkspaceFile> = {};
        Object.entries(files).forEach(([filePath, file]) => {
          const isChild = filePath === oldPath || filePath.startsWith(`${oldPath}/`);
          const renamedPath = isChild ? `${newPath}${filePath.slice(oldPath.length)}` : filePath;
          nextFiles[renamedPath] = {
            ...file,
            path: renamedPath,
            name: renamedPath.split('/').pop() ?? renamedPath,
            crumbs: renamedPath.split('/').slice(0, -1)
          };
        });
        const tree = await bridge.getWorkspaceTree();
        setWorkspace((previous) => (previous ? { ...previous, tree } : previous));
        setFiles(filesFromTree(tree, nextFiles));
        setOpenTabs((previous) =>
          previous.map((tab) =>
            tab === oldPath || tab.startsWith(`${oldPath}/`)
              ? `${newPath}${tab.slice(oldPath.length)}`
              : tab
          )
        );
        setActiveTab((previous) =>
          previous === oldPath || previous.startsWith(`${oldPath}/`)
            ? `${newPath}${previous.slice(oldPath.length)}`
            : previous
        );
        setSecondaryTab((previous) =>
          previous === oldPath || previous.startsWith(`${oldPath}/`)
            ? `${newPath}${previous.slice(oldPath.length)}`
            : previous
        );
        setBreakpointsByPath((previous) => {
          const next = { ...previous };
          Object.entries(previous).forEach(([filePath, lines]) => {
            if (filePath === oldPath || filePath.startsWith(`${oldPath}/`)) {
              delete next[filePath];
              next[`${newPath}${filePath.slice(oldPath.length)}`] = lines;
            }
          });
          return next;
        });
        setExpandedFolders((previous) => {
          const next = new Set<string>();
          previous.forEach((folder) =>
            next.add(
              folder === oldPath || folder.startsWith(`${oldPath}/`)
                ? `${newPath}${folder.slice(oldPath.length)}`
                : folder
            )
          );
          return next;
        });
        showToast(`Renamed to ${name.trim()}`);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Unable to rename entry.');
      }
    },
    [files, showToast, workspace]
  );

  const deleteEntry = useCallback(
    async (relativePath: string, isFolder: boolean) => {
      const bridge = window.orbitBridge;
      if (!bridge || !workspace) return;
      const affectedPaths = Object.keys(files).filter(
        (filePath) => filePath === relativePath || filePath.startsWith(`${relativePath}/`)
      );
      const dirtyNames = affectedPaths
        .map((filePath) => files[filePath])
        .filter((file) => file.isDirty)
        .map((file) => file.name);
      if (dirtyNames.length > 0) {
        const names = dirtyNames.slice(0, 4).join(', ');
        const more = dirtyNames.length > 4 ? ` and ${dirtyNames.length - 4} more` : '';
        if (!window.confirm(`Discard unsaved changes in ${names}${more} and delete this entry?`)) {
          return;
        }
      }
      const name = relativePath.split('/').pop() ?? relativePath;
      if (!window.confirm(`Delete ${isFolder ? 'folder and all its contents' : 'file'} "${name}"?`)) {
        return;
      }
      try {
        const deletion = await bridge.deleteWorkspaceEntry(relativePath);
        const restorableFiles = Object.fromEntries(
          Object.entries(files).map(([filePath, file]) => [
            filePath,
            file.isDirty && (filePath === relativePath || filePath.startsWith(`${relativePath}/`))
              ? { ...file, content: file.savedContent ?? file.content, isDirty: false }
              : file
          ])
        );
        setUndoDeleteEntries((previous) => [...previous, {
          token: deletion.token,
          files: restorableFiles,
          openTabs,
          activeTab,
          secondaryTab,
          expandedFolders
        }]);
        const preserved = { ...files };
        affectedPaths.forEach((filePath) => delete preserved[filePath]);
        const tree = await bridge.getWorkspaceTree();
        const remainingTabs = openTabs.filter(
          (tab) => tab !== relativePath && !tab.startsWith(`${relativePath}/`)
        );
        if (remainingTabs.length === 0) remainingTabs.push(WELCOME_TAB_ID);
        if (activeTab === relativePath || activeTab.startsWith(`${relativePath}/`)) {
          setActiveTab(remainingTabs[remainingTabs.length - 1]);
        }
        if (secondaryTab === relativePath || secondaryTab.startsWith(`${relativePath}/`)) {
          setSecondaryTab(remainingTabs[remainingTabs.length - 1]);
        }
        setOpenTabs(remainingTabs);
        setWorkspace((previous) => (previous ? { ...previous, tree } : previous));
        setFiles(filesFromTree(tree, preserved));
        setExpandedFolders((previous) => {
          const next = new Set(previous);
          [...next].forEach((folder) => {
            if (folder === relativePath || folder.startsWith(`${relativePath}/`)) {
              next.delete(folder);
            }
          });
          return next;
        });
        showToast(`Deleted ${name}`);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Unable to delete entry.');
      }
    },
    [activeTab, expandedFolders, files, openTabs, secondaryTab, showToast, workspace]
  );

  const undoDeleteEntry = useCallback(async () => {
    const bridge = window.orbitBridge;
    const previousDelete = undoDeleteEntries.at(-1);
    if (!bridge || !workspace || !previousDelete) return;
    try {
      await bridge.undoWorkspaceDelete(previousDelete.token);
      const tree = await bridge.getWorkspaceTree();
      setWorkspace((previous) => previous ? { ...previous, tree } : previous);
      setFiles(filesFromTree(tree, previousDelete.files));
      setOpenTabs(previousDelete.openTabs);
      setActiveTab(previousDelete.activeTab);
      setSecondaryTab(previousDelete.secondaryTab);
      setExpandedFolders(previousDelete.expandedFolders);
      setUndoDeleteEntries((previous) => previous.slice(0, -1));
      showToast('Restored deleted file or folder.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to restore the deleted entry.');
    }
  }, [showToast, undoDeleteEntries, workspace]);

  const handleSelectView = useCallback((target: SidebarView, collapse = false) => {
    setView(target);
    setSidebarOpen(collapse ? false : true);
  }, []);

  const runProjectSearch = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge || !workspace || !searchQuery.trim()) return;
    setSearchMessage('Searching…');
    try {
      const results = await bridge.searchWorkspace(searchQuery, searchFolder);
      setSearchResults(results);
      setSearchMessage(results.length ? `${results.length} result${results.length === 1 ? '' : 's'}` : 'No results found.');
    } catch (error) {
      setSearchResults([]);
      setSearchMessage(error instanceof Error ? error.message : 'Unable to search this workspace.');
    }
  }, [searchFolder, searchQuery, workspace]);

  const openSearchResult = useCallback((result: WorkspaceSearchResult) => {
    void openFile(result.path, result.line, 'primary');
  }, [openFile]);

  const createTerminal = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge) { showToast('The terminal is unavailable outside the Orbit desktop app.'); return; }
    try {
      const activeDirectory = !workspace && activeFile?.externalPath
        ? activeFile.externalPath.replace(/[\\/][^\\/]+$/, '')
        : '';
      const session = await bridge.createTerminal(terminalWorkingDirectory || activeDirectory);
      setTerminalSessions((previous) => [...previous, session]);
      setActiveTerminalId(session.id);
      setDeveloperPanelView('terminal');
      setDeveloperPanelOpen(true);
    } catch (error) { showToast(error instanceof Error ? error.message : 'Unable to start terminal.'); }
  }, [activeFile?.externalPath, showToast, terminalWorkingDirectory, workspace]);

  const selectTerminalWorkingDirectory = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge) { showToast('The terminal is unavailable outside the Orbit desktop app.'); return; }
    try {
      const selected = await bridge.selectTerminalWorkingDirectory();
      if (!selected) return;
      setTerminalWorkingDirectory(selected.relativePath);
      showToast(`New terminals will start in ${selected.relativePath || workspace?.name || 'the home folder'}.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to select terminal directory.');
    }
  }, [showToast, workspace]);

  const closeTerminal = useCallback((id: string) => {
    void window.orbitBridge?.closeTerminal(id);
    setTerminalSessions((previous) => {
      const next = previous.filter((session) => session.id !== id);
      setActiveTerminalId((active) => active === id ? next.at(-1)?.id : active);
      return next;
    });
  }, []);

  const runActiveProgram = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge || !activeFile || (!workspace && !activeFile.externalToken) || (workspace && !activeFile.diskBacked)) {
      showToast('Open a saved source file to run it.');
      return;
    }
    if (runningExecution) return;
    try {
      if (activeFile.isDirty) {
        if (activeFile.externalToken) await bridge.saveStandaloneFile(activeFile.externalToken, activeFile.content);
        else await bridge.writeWorkspaceFile(activeFile.path, activeFile.content);
        setFiles((previous) => ({ ...previous, [activeFile.path]: { ...previous[activeFile.path], savedContent: activeFile.content, isDirty: false } }));
      }
      setExecutionOutput(`Running ${activeFile.path}\r\n`);
      setDeveloperPanelView('output');
      setDeveloperPanelOpen(true);
      const execution = await bridge.runProgram(activeFile.path, activeFile.externalToken);
      executionStartedAt.current = Date.now();
      setRunningExecution(execution);
    } catch (error) {
      setExecutionOutput((previous) => `${previous}${error instanceof Error ? error.message : 'Unable to run program.'}\r\n`);
      setDeveloperPanelView('output');
      setDeveloperPanelOpen(true);
    }
  }, [activeFile, runningExecution, showToast, workspace]);

  const applyExamLayoutPreset = useCallback((preset: ExamLayoutPreset) => {
    const target = EXAM_LAYOUT_PRESETS[preset];
    const nextWidth = clampQuestionPanelWidth(target.questionPanelWidth, window.innerWidth, 0);
    const nextHeight = clampDeveloperPanelHeight(target.developerPanelHeight, window.innerHeight);
    setExamLayout({
      preset,
      questionPanelWidth: nextWidth,
      questionPanelCollapsed: false,
      developerPanelHeight: nextHeight,
      developerPanelOpen: target.developerPanelOpen
    });
    setDeveloperPanelHeight(nextHeight);
    setDeveloperPanelOpen(target.developerPanelOpen);
  }, []);

  const resetExamLayout = useCallback(() => {
    const defaults = defaultExamLayoutPrefs();
    const nextWidth = clampQuestionPanelWidth(defaults.questionPanelWidth, window.innerWidth, 0);
    const nextHeight = clampDeveloperPanelHeight(defaults.developerPanelHeight, window.innerHeight);
    setExamLayout({ ...defaults, questionPanelWidth: nextWidth, developerPanelHeight: nextHeight });
    setDeveloperPanelHeight(nextHeight);
    setDeveloperPanelOpen(true);
    setSplitOpen(false);
    setSidebarOpen(false);
  }, []);

  const startPractical = useCallback(async (exercise: PracticalExercise, preserveTimer = false) => {
    if (!workspace) {
      showToast('Open a coding workspace before starting this exercise.');
      return;
    }
    if (!requireAuth('student', 'Practice Mode')) return;
    const bridge = window.orbitBridge;
    if (!bridge) {
      showToast('Practical workspaces are available in the Orbit desktop app.');
      return;
    }

    const starterFiles = exercise.starterFiles.length ? exercise.starterFiles : [{ path: 'main.py', content: '' }];
    const normalizeStarterPath = (relative: string) =>
      relative.replaceAll('\\', '/').replace(/^\/+/, '');
    const primaryRelative = normalizeStarterPath(starterFiles[0].path);
    const primaryPath = `practice-${exercise.id}/${primaryRelative}`;
    const ensureParentFolders = async (filePath: string) => {
      const segments = filePath.split('/').slice(0, -1).filter(Boolean);
      let current = '';
      for (const segment of segments) {
        current = current ? `${current}/${segment}` : segment;
        try {
          await bridge.createWorkspaceFolder(current);
        } catch (folderError) {
          const message = folderError instanceof Error ? folderError.message : String(folderError);
          if (!/already exists|EEXIST/i.test(message)) {
            throw folderError;
          }
        }
      }
    };
    try {
      const existing = files[primaryPath];
      if (existing) {
        await openFile(primaryPath, undefined, 'primary');
      } else {
        let primaryContent = starterFiles[0].content;
        for (let index = 0; index < starterFiles.length; index += 1) {
          const starter = starterFiles[index];
          const filePath = `practice-${exercise.id}/${normalizeStarterPath(starter.path)}`;
          await ensureParentFolders(filePath);
          let fileExists = false;
          try {
            const saved = await bridge.readWorkspaceFile(filePath);
            fileExists = true;
            if (index === 0) primaryContent = saved;
          } catch (readError) {
            const message = readError instanceof Error ? readError.message : String(readError);
            if (!/does not exist|ENOENT/i.test(message)) {
              throw readError;
            }
          }
          if (!fileExists) {
            await bridge.createWorkspaceFile(filePath);
            await bridge.writeWorkspaceFile(filePath, starter.content);
          }
        }
        const tree = await bridge.getWorkspaceTree();
        const primarySegments = primaryPath.split('/');
        const starterFile: WorkspaceFile = {
          path: primaryPath,
          name: primarySegments[primarySegments.length - 1] ?? primaryPath,
          crumbs: primarySegments.slice(0, -1),
          lang: primaryPath.toLowerCase().endsWith('.py') ? 'python' : 'plaintext',
          content: primaryContent,
          savedContent: primaryContent,
          diskBacked: true,
          loaded: true,
          isDirty: false
        };
        setWorkspace((previous) => previous ? { ...previous, tree } : previous);
        setFiles((previous) => ({ ...previous, [primaryPath]: starterFile }));
        setOpenTabs((previous) => previous.includes(primaryPath) ? previous : [...previous, primaryPath]);
        setActiveGroup('primary');
        setActiveTab(primaryPath);
      }
      setActivePractical(exercise);
      setPracticalResult(undefined);
      setConfirmSubmitOpen(false);
      setSubmissionSummaryAttempt(null);
      if (!preserveTimer) {
        const duration = Math.max(60, (exercise.durationMinutes || 30) * 60);
        setExamTimeRemaining(duration);
        setExamInitialDuration(duration);
        setExamStartedAt(new Date().toISOString());
        setSubmittedQuestionIds(new Set());
      }
      expiredPracticalRef.current = false;
      setSplitOpen(false);
      setSidebarOpen(false);
      setDeveloperPanelView('output');
      setDeveloperPanelHeight(clampDeveloperPanelHeight(examLayout.developerPanelHeight, window.innerHeight));
      setDeveloperPanelOpen(examLayout.developerPanelOpen);
      setExamLayout((prev) => ({
        ...prev,
        questionPanelCollapsed: false,
        questionPanelWidth: clampQuestionPanelWidth(prev.questionPanelWidth, window.innerWidth, 0)
      }));
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to prepare the practical workspace.');
    }
  }, [examLayout.developerPanelHeight, examLayout.developerPanelOpen, files, openFile, requireAuth, showToast, workspace]);

  const evaluatePractical = useCallback(async () => {
    if (!activePractical || !activeFile || !window.orbitBridge) return;
    if (!requireAuth('student', 'Practice Mode')) return;
    try {
      if (activeFile.isDirty) await saveFile(false);
      setEvaluatingPractical(true);
      const result = await window.orbitBridge.evaluatePractical(activePractical.id, activeFile.path, { mode: 'visible' });
      setPracticalResult(result);
      const lines = result.results.map((item) => {
        const header = `${item.name}: ${item.status.replaceAll('_', ' ')} (${item.durationMs}ms)`;
        if (item.passed) return header;
        const details = [
          item.expectedOutput !== undefined ? `  Expected: ${item.expectedOutput}` : '',
          item.actualOutput !== undefined ? `  Actual: ${item.actualOutput || '(empty)'}` : '',
          item.error ? `  Error: ${item.error.trim()}` : ''
        ].filter(Boolean);
        return [header, ...details].join('\n');
      });
      if (result.hiddenDeferredCount > 0) {
        lines.push(`\n${result.hiddenDeferredCount} hidden test case${result.hiddenDeferredCount === 1 ? '' : 's'} will run privately on submission.`);
      }
      setExecutionOutput(lines.join('\n'));
      setDeveloperPanelView('output');
      setDeveloperPanelOpen(true);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to evaluate this practical.');
    } finally {
      setEvaluatingPractical(false);
    }
  }, [activeFile, activePractical, requireAuth, saveFile, showToast]);

  const submitPractical = useCallback(async (reason: 'confirmed' | 'time-expired' = 'confirmed') => {
    if (!activePractical || !window.orbitBridge || submittingPractical) return;
    if (!requireAuth('student', 'Practice Mode')) return;
    const starterPath = `practice-${activePractical.id}/${activePractical.starterFiles[0]?.path ?? 'main.py'}`;
    const targetPath = activeFile?.diskBacked ? activeFile.path : starterPath;
    try {
      setSubmittingPractical(true);
      if (activeFile?.isDirty) await saveFile(false);
      const durationSeconds = examInitialDuration > 0 && examTimeRemaining !== null
        ? Math.max(0, examInitialDuration - examTimeRemaining)
        : 0;
      const { attempt, report } = await window.orbitBridge.submitPractical({
        questionId: activePractical.id,
        relativePath: targetPath,
        reason,
        durationSeconds,
        startedAt: examStartedAt ?? undefined
      });
      setPracticalReport(report);
      setPracticalAttempts(report.recentAttempts);
      setSubmittedQuestionIds((prev) => {
        const next = new Set(prev);
        next.add(activePractical.id);
        return next;
      });
      setConfirmSubmitOpen(false);
      setSubmissionSummaryAttempt(attempt);
      setExecutionOutput(
        `Submission recorded (${reason === 'time-expired' ? 'time expired' : 'confirmed'}): ` +
        `${attempt.score}/${attempt.maxScore} marks (${attempt.percentage}%)\n` +
        `Visible: ${attempt.visiblePassed}/${attempt.visibleTotal} · Hidden: ${attempt.hiddenPassed}/${attempt.hiddenTotal}\n` +
        attempt.feedback.map((item) => `- ${item}`).join('\n')
      );
      setDeveloperPanelView('output');
      setDeveloperPanelOpen(true);
      showToast(reason === 'time-expired' ? 'Time expired; submission graded and recorded.' : 'Submission graded and recorded.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to submit this practical.');
    } finally {
      setSubmittingPractical(false);
    }
  }, [activeFile, activePractical, examInitialDuration, examStartedAt, examTimeRemaining, requireAuth, saveFile, showToast, submittingPractical]);

  useEffect(() => {
    if (!activePractical || examTimeRemaining === null || examTimeRemaining === 0) return;
    const timer = window.setTimeout(
      () => setExamTimeRemaining((remaining) => remaining === null ? null : Math.max(remaining - 1, 0)),
      1000
    );
    return () => window.clearTimeout(timer);
  }, [activePractical, examTimeRemaining]);

  useEffect(() => {
    if (!activePractical || examTimeRemaining !== 0 || expiredPracticalRef.current) return;
    expiredPracticalRef.current = true;
    void submitPractical('time-expired');
  }, [activePractical, examTimeRemaining, submitPractical]);

  useEffect(() => {
    if (!activePractical || !activeFile?.isDirty) return;
    const autosave = window.setTimeout(() => { void saveFile(false); }, 1500);
    return () => window.clearTimeout(autosave);
  }, [activeFile?.content, activeFile?.isDirty, activePractical, saveFile]);

  const stopActiveProgram = useCallback(() => {
    if (!runningExecution) return;
    void window.orbitBridge?.stopProgram(runningExecution.id);
  }, [runningExecution]);

  const sendExecutionInput = useCallback((data: string) => {
    if (runningExecution && data) window.orbitBridge?.writeProgramInput(runningExecution.id, data);
  }, [runningExecution]);

  const copyExecutionOutput = useCallback(async () => {
    try { await navigator.clipboard.writeText(executionOutput); showToast('Output copied.'); }
    catch { showToast('Unable to copy output.'); }
  }, [executionOutput, showToast]);

  const sendDebugRequest = useCallback(async (
    command: string,
    args: Record<string, unknown> = {}
  ): Promise<OrbitDapResponse> => {
    if (!debugSession) throw new Error('No active debug session.');
    const bridge = window.orbitBridge;
    if (!bridge) throw new Error('The debug adapter is unavailable.');
    const request = {
      seq: ++debugRequestSequence.current,
      type: 'request' as const,
      command,
      arguments: args
    };
    const response = await bridge.sendDebugRequest(debugSession.id, request);
    if (!response.success) throw new Error(response.message ?? `${command} failed.`);
    return response;
  }, [debugSession]);

  const sendDebugBreakpoints = useCallback(async (relativePath: string, lines: number[]) => {
    try {
      const separator = workspace?.path.includes('\\') ? '\\' : '/';
      const root = workspace?.path.replace(/[\\/]+$/, '') ?? '';
      const filePath = `${root}${separator}${relativePath.replaceAll(/[\\/]/g, separator)}`;
      await sendDebugRequest('setBreakpoints', {
        source: { name: relativePath.split(/[\\/]/).pop(), path: filePath },
        breakpoints: lines.map((line) => ({ line }))
      });
    } catch (error) {
      setDebugOutput((previous) => `${previous}${error instanceof Error ? `${error.message}\r\n` : 'Unable to update breakpoints.\r\n'}`);
    }
  }, [sendDebugRequest, workspace?.path]);

  const toggleBreakpoint = useCallback((relativePath: string, line: number) => {
    setBreakpointsByPath((previous) => {
      const current = previous[relativePath] ?? [];
      const nextLines = current.includes(line)
        ? current.filter((value) => value !== line)
        : [...current, line].sort((a, b) => a - b);
      if (debugSession?.path === relativePath) void sendDebugBreakpoints(relativePath, nextLines);
      return { ...previous, [relativePath]: nextLines };
    });
  }, [debugSession?.path, sendDebugBreakpoints]);

  const startDebugging = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge || !workspace || !activeFile?.diskBacked) { showToast('Open a JavaScript file in a workspace to debug it.'); return; }
    if (!['javascript', 'javascriptreact'].includes(activeFile.lang)) { showToast('The built-in debugger currently supports JavaScript files.'); return; }
    if (debugSession) { showToast('Stop the current debug session before starting another.'); return; }
    let session: OrbitDebugSession | undefined;
    try {
      if (activeFile.isDirty) await bridge.writeWorkspaceFile(activeFile.path, activeFile.content);
      setDebugOutput(`Starting Node.js debug adapter for ${activeFile.path}\r\n`);
      setDebugVariables([]);
      setDebugStopped(false);
      setDeveloperPanelView('debug');
      setDeveloperPanelOpen(true);
      session = await bridge.startDebug(activeFile.path);
      setDebugSession(session);
      const send = async (command: string, args: Record<string, unknown> = {}) => {
        const request = {
          seq: ++debugRequestSequence.current,
          type: 'request' as const,
          command,
          arguments: args
        };
        const response = await bridge.sendDebugRequest(session!.id, request);
        if (!response.success) throw new Error(response.message ?? `${command} failed.`);
        return response;
      };
      await send('initialize', { adapterID: 'orbit-node', linesStartAt1: true, columnsStartAt1: true });
      await send('launch', { program: activeFile.path, stopOnEntry: false });
      const separator = workspace.path.includes('\\') ? '\\' : '/';
      const sourcePath = `${workspace.path.replace(/[\\/]+$/, '')}${separator}${activeFile.path.replaceAll(/[\\/]/g, separator)}`;
      await send('setBreakpoints', {
        source: { name: activeFile.name, path: sourcePath },
        breakpoints: (breakpointsByPath[activeFile.path] ?? []).map((line) => ({ line }))
      });
      await send('setExceptionBreakpoints', { filters: ['uncaught'] });
      await send('configurationDone');
    } catch (error) {
      if (session) {
        await bridge.stopDebug(session.id);
        setDebugSession(undefined);
      }
      setDebugOutput((previous) => `${previous}${error instanceof Error ? `${error.message}\r\n` : 'Unable to start debugger.\r\n'}`);
    }
  }, [activeFile, breakpointsByPath, debugSession, showToast, workspace]);

  const stopDebugging = useCallback(() => {
    if (!debugSession) return;
    void window.orbitBridge?.stopDebug(debugSession.id);
    setDebugSession(undefined);
    setDebugStopped(false);
    setDebugVariables([]);
  }, [debugSession]);

  const controlDebug = useCallback(async (command: 'continue' | 'pause' | 'next' | 'stepIn' | 'stepOut') => {
    try {
      await sendDebugRequest(command, command === 'continue' || command === 'pause' ? { threadId: 1 } : { threadId: 1, singleThread: true });
    } catch (error) {
      setDebugOutput((previous) => `${previous}${error instanceof Error ? `${error.message}\r\n` : 'Debug command failed.\r\n'}`);
    }
  }, [sendDebugRequest]);

  const inspectDebugVariables = useCallback(async () => {
    try {
      const stack = await sendDebugRequest('stackTrace', { threadId: 1, startFrame: 0, levels: 20 });
      const frames = Array.isArray(stack.body.stackFrames) ? stack.body.stackFrames : [];
      const frame = frames[0] as { id: number; name: string; line: number; source?: { path?: string } } | undefined;
      if (!frame) {
        setDebugVariables([]);
        return;
      }
      const scopeResponse = await sendDebugRequest('scopes', { frameId: frame.id });
      const scopes = Array.isArray(scopeResponse.body.scopes)
        ? scopeResponse.body.scopes as Array<{ name: string; variablesReference: number; expensive?: boolean }>
        : [];
      const variables: Array<{ scope: string; name: string; value: string; type?: string }> = [];
      for (const scope of scopes.filter((item) => !item.expensive)) {
        const response = await sendDebugRequest('variables', { variablesReference: scope.variablesReference });
        const entries = Array.isArray(response.body.variables)
          ? response.body.variables as Array<{ name: string; value: string; type?: string }>
          : [];
        variables.push(...entries.map((item) => ({ scope: scope.name, ...item })));
      }
      setDebugVariables(variables);
      setDebugOutput((previous) => `${previous}\r\n[${frame.name} · line ${frame.line}]\r\n`);
    } catch (error) {
      setDebugOutput((previous) => `${previous}${error instanceof Error ? `${error.message}\r\n` : 'Unable to inspect variables.\r\n'}`);
    }
  }, [sendDebugRequest]);

  const evaluateDebugExpression = useCallback(async (expression: string) => {
    try {
      const response = await sendDebugRequest('evaluate', { expression, context: 'repl' });
      const result = response.body.result as { value?: string } | undefined;
      setDebugOutput((previous) => `${previous}> ${expression}\r\n${result?.value ?? 'undefined'}\r\n`);
    } catch (error) {
      setDebugOutput((previous) => `${previous}> ${expression}\r\n${error instanceof Error ? error.message : 'Evaluation failed.'}\r\n`);
    }
  }, [sendDebugRequest]);

  const toggleSplitEditor = useCallback(() => {
    setSplitOpen((wasOpen) => {
      if (!wasOpen) {
        setSecondaryTab(activeTab);
        setActiveGroup('secondary');
      } else {
        setActiveGroup('primary');
      }
      return !wasOpen;
    });
  }, [activeTab]);

  const executeCommand = useCallback(
    (commandId: string) => {
      setPaletteOpen(false);
      if (commandId === 'open-folder') void openWorkspace();
      else if (commandId === 'create-workspace') void createWorkspace();
      else if (commandId === 'close-workspace') void closeWorkspace();
      else if (commandId === 'open-file') void openFilePicker();
      else if (commandId === 'save') void saveFile();
      else if (commandId === 'save-as') void saveFileAs();
      else if (commandId === 'sidebar') setSidebarOpen((previous) => !previous);
      else if (commandId === 'developer-panel') setDeveloperPanelOpen((previous) => !previous);
      else if (commandId === 'terminal') void createTerminal();
      else if (commandId === 'welcome') { setHomeView('welcome'); showWelcome(); }
      else if (commandId === 'theme') setTheme((previous) => (previous === 'dark' ? 'light' : 'dark'));
      else if (commandId === 'run') void runActiveProgram();
    },
    [closeWorkspace, createTerminal, createWorkspace, openFilePicker, openWorkspace, runActiveProgram, saveFile, saveFileAs, showWelcome]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'p') {
        event.preventDefault();
        setPaletteQuery('');
        setPaletteOpen((previous) => !previous);
      } else if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setView('search');
        setSidebarOpen(true);
      } else if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveFileAs();
      } else if (event.ctrlKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveFile();
      } else if (event.ctrlKey && event.key.toLowerCase() === 'o') {
        event.preventDefault();
        void openFilePicker();
      } else if (event.ctrlKey && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        setSidebarOpen((previous) => !previous);
      } else if (event.ctrlKey && event.key.toLowerCase() === 'j') {
        event.preventDefault();
        setDeveloperPanelOpen((previous) => !previous);
      } else if (event.ctrlKey && event.shiftKey && event.key === '`') {
        event.preventDefault();
        void createTerminal();
      } else if (event.ctrlKey && event.key === '`') {
        event.preventDefault();
        setDeveloperPanelView('terminal');
        setDeveloperPanelOpen((previous) => !previous);
      } else if (event.ctrlKey && event.key === '\\') {
        event.preventDefault();
        toggleSplitEditor();
      } else if (event.ctrlKey && event.key === 'F5') {
        event.preventDefault();
        void runActiveProgram();
      } else if (event.shiftKey && event.key === 'F5') {
        event.preventDefault();
        stopActiveProgram();
      } else if (event.key === 'F5') {
        event.preventDefault();
        void startDebugging();
      } else if (event.key === 'Escape' && paletteOpen) {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createTerminal, openFilePicker, paletteOpen, runActiveProgram, saveFile, saveFileAs, startDebugging, stopActiveProgram, toggleSplitEditor]);

  const hasWco = Boolean(
    typeof navigator !== 'undefined' &&
      (navigator as Navigator & { windowControlsOverlay?: { visible: boolean } })
        .windowControlsOverlay?.visible
  );
  const activeTitle = activeFile
    ? `${activeFile.isDirty ? '● ' : ''}${activeFile.name} — ${workspace?.name ?? 'Standalone File'}`
    : workspace?.name ?? 'Orbit — No workspace';

  const renderEditorPane = (file: WorkspaceFile | undefined, group: 'primary' | 'secondary') => (
    <div className={`editor-pane ${activeGroup === group ? 'active-pane' : ''}`}>
      {file ? (
        <>
          <div className="crumb">
            {[...file.crumbs, file.name].map((part, index, parts) => (
              <React.Fragment key={`${group}-${part}-${index}`}>
                {index === parts.length - 1 ? (
                  <><FileIcon filename={file.name} /><b>{part}</b></>
                ) : <span>{part}</span>}
                {index < parts.length - 1 && <span className="crumb-sep">›</span>}
              </React.Fragment>
            ))}
          </div>
          <React.Suspense fallback={<div className="editor-loading" aria-live="polite">Loading editor…</div>}>
            {file.name.toLowerCase().endsWith('.ipynb') ? (
              <NotebookEditorView
                file={file}
                theme={theme}
                onContentChange={onContentChange}
                onFocus={() => setActiveGroup(group)}
              />
            ) : (
              <MonacoEditorView
                projectId={workspace?.id ?? 'no-workspace'}
                file={file}
                theme={theme}
                minimap={minimap}
                breakpointLines={breakpointsByPath[file.path] ?? []}
                onToggleBreakpoint={toggleBreakpoint}
                targetLine={group === 'primary' ? targetLine : undefined}
                onContentChange={onContentChange}
                onCursorChange={(line, column) => {
                  setCursorPos({ line, column });
                }}
                onFocus={() => setActiveGroup(group)}
                onSelectionChange={setEditorSelection}
                workspaceFiles={languageWorkspaceFiles}
                onDiagnosticCountChange={setDiagnosticCount}
                onLanguageServerError={showToast}
              />
            )}
          </React.Suspense>
        </>
      ) : homeView === 'welcome' ? (
        <WelcomeView
          workspaceName={workspace?.name}
          workspacePath={workspace?.path}
          recentWorkspaces={recentWorkspaces}
          examCount={practicalCatalog.examinations.length}
          questionCount={practicalCatalog.questions.length}
          courseCount={practicalCatalog.courses.length}
          onOpenWorkspace={() => void openWorkspace()}
          onCreateWorkspace={() => void createWorkspace()}
          onOpenFile={() => void openFilePicker()}
          onOpenRecentWorkspace={(workspacePath) => void openRecentWorkspace(workspacePath)}
          onCloseWorkspace={() => void closeWorkspace()}
          onOpenSample={openSampleEditor}
          onOpenTerminal={() => void createTerminal()}
          onOpenPalette={() => {
            setPaletteQuery('');
            setPaletteOpen(true);
          }}
          onOpenPracticalExams={() => {
            if (!requireAuth('student', 'Practice Mode')) return;
            setReturnMode('exams');
            setDashboardTab('courses');
            setHomeView('exams');
            void refreshPracticalReport();
          }}
          onOpenPracticeMode={() => {
            if (!requireAuth('student', 'Practice Mode')) return;
            setReturnMode('practice');
            setDashboardTab('courses');
            setHomeView('practice');
            void refreshPracticalReport();
          }}
          onOpenExamBuilder={() => {
            if (!requireAuth('lecturer', 'Lecturer tools')) return;
            setHomeView('builder');
          }}
        />
      ) : (
        <PracticalDashboard
          mode={homeView}
          onChangeMode={(nextMode) => {
            const requiredRole = nextMode === 'builder' ? 'lecturer' : 'student';
            const feature = nextMode === 'builder' ? 'Lecturer tools' : 'Practice Mode';
            if (!requireAuth(requiredRole, feature)) return;
            if (nextMode !== 'builder') setReturnMode(nextMode);
            setDashboardTab('courses');
            setHomeView(nextMode);
          }}
          onBackHome={() => setHomeView('welcome')}
          workspaceName={workspace?.name}
          recentWorkspaces={recentWorkspaces}
          catalog={practicalCatalog}
          attempts={practicalAttempts}
          report={practicalReport}
          activeTab={dashboardTab}
          onChangeTab={setDashboardTab}
          onSaveCatalog={(catalog) => {
            void window.orbitBridge?.savePracticalCatalog(catalog)
              .then((saved) => {
                setPracticalCatalog(saved);
                showToast('Practical catalog saved.');
                return refreshPracticalReport();
              })
              .catch(() => showToast('Unable to save practical catalog.'));
          }}
          onImportCatalog={() => {
            void window.orbitBridge?.importPracticalCatalog()
              .then((imported) => {
                if (!imported) return;
                setPracticalCatalog(imported);
                showToast(`Imported catalog: ${imported.institution?.name ?? 'Institution'}.`);
                return refreshPracticalReport();
              })
              .catch((error: unknown) => showToast(error instanceof Error ? error.message : 'Unable to import institution catalog.'));
          }}
          onOpenWorkspace={() => void openWorkspace()}
          onOpenRecentWorkspace={(workspacePath) => void openRecentWorkspace(workspacePath)}
          onStartPractical={(exercise) => {
            if (homeView !== 'builder') setReturnMode(homeView);
            void startPractical(exercise);
          }}
        />
      )}
    </div>
  );

  const activeExamQuestions = activePractical
    ? practicalCatalog.questions
      .filter((item) => item.examinationId === activePractical.examinationId)
      .map((item) => ({ ...item, course: activePractical.course, examination: activePractical.examination }))
    : [];
  const activeQuestionIndex = activePractical
    ? activeExamQuestions.findIndex((item) => item.id === activePractical.id)
    : -1;
  const nextExamQuestion = activeQuestionIndex >= 0 ? activeExamQuestions[activeQuestionIndex + 1] : undefined;

  return (
    <>
      <main className={`work ${resizingSidebar || resizingDeveloperPanel || resizingQuestionPanel ? 'resizing' : ''}`}>
        <TitleBar
          title={activeTitle}
          hasWco={hasWco}
          sidebarOpen={sidebarOpen}
          isSettingsActive={sidebarOpen && view === 'settings'}
          developerPanelOpen={developerPanelOpen}
          onToggleSidebar={() => setSidebarOpen((previous) => !previous)}
          onToggleDeveloperPanel={() => setDeveloperPanelOpen((previous) => !previous)}
          onOpenSettings={() => {
            setView('settings');
            setSidebarOpen(true);
          }}
        />
        <div className="body">
          <ActivityBar
            view={view}
            onSelectView={handleSelectView}
            onOpenWelcome={showWelcome}
            onOpenPalette={() => {
              setPaletteQuery('');
              setPaletteOpen(true);
            }}
            authUser={authUser}
            onSignIn={onRequireAuth}
            onLogout={onLogout}
            logoutError={logoutError}
            loggingOut={loggingOut}
          />
          <Sidebar
            open={sidebarOpen}
            width={sidebarWidth}
            view={view}
            projectName={workspace?.name ?? 'No Folder Open'}
            workspacePath={workspace?.path ?? ''}
            isDiskWorkspace={Boolean(workspace)}
            tree={workspace?.tree ?? []}
            files={files}
            expandedFolders={expandedFolders}
            projectExpanded={projectExpanded}
            activeTab={activeTab}
            theme={theme}
            minimap={minimap}
            searchQuery={searchQuery}
            searchFolder={searchFolder}
            searchResults={searchResults}
            searchMessage={searchMessage}
            onBeforeBranchSwitch={() => confirmDiscardUnsaved('switching branches')}
            onBranchSwitched={refreshWorkspaceAfterBranchChange}
            onToggleProject={() => setProjectExpanded((previous) => !previous)}
            onToggleFolder={(id) =>
              setExpandedFolders((previous) => {
                const next = new Set(previous);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onOpenFile={openFile}
            onOpenWorkspace={() => void openWorkspace()}
            onOpenFilePicker={() => void openFilePicker()}
            onCreateFile={(parentPath) => void createEntry('file', parentPath)}
            onCreateFolder={(parentPath) => void createEntry('folder', parentPath)}
            onRenameEntry={(path) => void renameEntry(path)}
            onDeleteEntry={(path, isFolder) => void deleteEntry(path, isFolder)}
            canUndoDelete={undoDeleteEntries.length > 0}
            onUndoDelete={() => void undoDeleteEntry()}
            onThemeChange={setTheme}
            onToggleMinimap={setMinimap}
            onSearchQueryChange={setSearchQuery}
            onSearchFolderChange={setSearchFolder}
            onRunSearch={() => void runProjectSearch()}
            onOpenSearchResult={openSearchResult}
            onSearchInFolder={(folder) => {
              setSearchFolder(folder);
              setView('search');
            }}
          />
          {sidebarOpen && (
            <div
              className={`resize-handle-v ${resizingSidebar ? 'active' : ''}`}
              onMouseDown={() => setResizingSidebar(true)}
              title="Resize Explorer"
            />
          )}

          <section className="center">
            <div className="tabs">
              {openTabs.map((tab) => {
                if (tab === WELCOME_TAB_ID) {
                  const isActive = activeTab === WELCOME_TAB_ID;
                  return (
                    <div
                      key={tab}
                      role="tab"
                      aria-selected={isActive}
                      className={`tab ${isActive ? 'active' : ''}`}
                      onClick={() => { setActiveGroup('primary'); setActiveTab(WELCOME_TAB_ID); }}
                    >
                      <Home size={13} strokeWidth={1.7} />
                      <span className="tab-name">Welcome</span>
                      <button
                        type="button"
                        className="tab-close"
                        title="Close Welcome tab"
                        onClick={(event) => {
                          event.stopPropagation();
                          closeTab(WELCOME_TAB_ID);
                        }}
                      >
                        ×
                      </button>
                    </div>
                  );
                }

                const file = files[tab];
                if (!file) return null;
                const isActive = activeTab === tab;
                return (
                  <div
                    key={tab}
                    role="tab"
                    aria-selected={isActive}
                    className={`tab ${isActive ? 'active' : ''}`}
                    onClick={() => void openFile(tab, undefined, 'primary')}
                  >
                    <FileIcon filename={file.name} />
                    <span className="tab-name">{file.name}</span>
                    {file.isDirty && <span className="dirty-indicator" title="Unsaved changes" />}
                    <button
                      type="button"
                      className="tab-close"
                      title={`Close ${file.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        closeTab(tab);
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
              })}

              <div className="tab-actions">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void saveFile()}
                  title="Save (Ctrl+S)"
                  disabled={!activeFile?.isDirty}
                >
                  <Save size={14} strokeWidth={1.7} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void saveFileAs()}
                  title="Save As (Ctrl+Shift+S)"
                  disabled={!activeFile}
                >
                  <SaveAll size={14} strokeWidth={1.7} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    setPaletteQuery('');
                    setPaletteOpen(true);
                  }}
                  title="Command Palette (Ctrl+Shift+P)"
                >
                  <MoreHorizontal size={14} strokeWidth={1.7} />
                </button>
                <button
                  type="button"
                  className={`icon-btn ${splitOpen ? 'active' : ''}`}
                  onClick={toggleSplitEditor}
                  title={splitOpen ? 'Close split editor' : 'Split editor right'}
                  aria-pressed={splitOpen}
                >
                  <Columns2 size={14} strokeWidth={1.7} />
                </button>
                <button
                  type="button"
                  className={`icon-btn ${developerPanelOpen ? 'active' : ''}`}
                  onClick={() => setDeveloperPanelOpen((previous) => !previous)}
                  title={developerPanelOpen ? 'Close developer panel' : 'Open developer panel'}
                >
                  <PanelBottom size={14} strokeWidth={1.7} />
                </button>
              </div>
            </div>

            <div className={`editor-groups ${splitOpen ? 'split' : ''} ${activePractical ? 'practical-editor-layout' : ''}`}>
              {activePractical && examTimeRemaining !== null && (
                examLayout.questionPanelCollapsed ? (
                  <div className="practical-collapsed-rail">
                    <button
                      type="button"
                      onClick={() => setExamLayout((prev) => ({ ...prev, questionPanelCollapsed: false }))}
                      title="Expand question panel"
                      aria-label="Expand question panel"
                    >
                      <PanelLeftOpen size={15} />
                    </button>
                    <span>Q{activeQuestionIndex + 1}</span>
                  </div>
                ) : (
                  <>
                    <PracticalQuestionPanel
                      exercise={activePractical}
                      questions={activeExamQuestions}
                      timeRemaining={examTimeRemaining}
                      width={examLayout.questionPanelWidth}
                      layoutPreset={examLayout.preset}
                      developerPanelOpen={developerPanelOpen}
                      onSelectPreset={applyExamLayoutPreset}
                      onToggleCollapse={() => setExamLayout((prev) => ({ ...prev, questionPanelCollapsed: true }))}
                      onToggleOutputPanel={() => {
                        setDeveloperPanelOpen((prev) => {
                          const next = !prev;
                          setExamLayout((layout) => ({ ...layout, developerPanelOpen: next }));
                          return next;
                        });
                      }}
                      onResetLayout={resetExamLayout}
                      onNavigate={(question) => void startPractical(question, true)}
                      onRun={() => void runActiveProgram()}
                      onEvaluate={() => void evaluatePractical()}
                      onRequestSubmit={() => setConfirmSubmitOpen(true)}
                      evaluating={evaluatingPractical}
                      submitting={submittingPractical}
                      result={practicalResult}
                      submittedQuestionIds={submittedQuestionIds}
                      onExit={() => {
                        if (activeFile?.isDirty && !window.confirm('Leave this practical? Your current changes will be autosaved.')) return;
                        if (activeFile?.isDirty) void saveFile(false);
                        setActivePractical(null);
                        setExamTimeRemaining(null);
                        setConfirmSubmitOpen(false);
                        setSubmissionSummaryAttempt(null);
                        setDeveloperPanelOpen(false);
                        setHomeView(returnMode);
                        showWelcome();
                        void refreshPracticalReport();
                      }}
                    />
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label="Resize question panel"
                      aria-valuenow={examLayout.questionPanelWidth}
                      tabIndex={0}
                      className={`resize-handle-v practical-resize-handle ${resizingQuestionPanel ? 'active' : ''}`}
                      onMouseDown={() => setResizingQuestionPanel(true)}
                      onKeyDown={(event) => {
                        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                          event.preventDefault();
                          const delta = event.key === 'ArrowRight' ? 24 : -24;
                          setExamLayout((prev) => ({
                            ...prev,
                            questionPanelWidth: clampQuestionPanelWidth(
                              prev.questionPanelWidth + delta,
                              window.innerWidth,
                              sidebarOpen ? sidebarWidth : 0
                            )
                          }));
                        }
                      }}
                      title="Drag or use arrow keys to resize question panel"
                    />
                  </>
                )
              )}
              {renderEditorPane(primaryFile, 'primary')}
              {splitOpen && (
                <div className="editor-pane-secondary">
                  <div className="secondary-editor-toolbar">
                    <span>Editor Group 2</span>
                    <button type="button" onClick={toggleSplitEditor} title="Close split editor">
                      <X size={14} />
                    </button>
                  </div>
                  {renderEditorPane(secondaryFile, 'secondary')}
                </div>
              )}
            </div>
            <DeveloperPanel
              open={developerPanelOpen}
              activeView={developerPanelView}
              height={developerPanelHeight}
              onSelect={setDeveloperPanelView}
              onClose={() => setDeveloperPanelOpen(false)}
              onResizeStart={() => setResizingDeveloperPanel(true)}
              sessions={terminalSessions}
              activeSessionId={activeTerminalId}
              splitTerminal={splitTerminal}
              onToggleSplitTerminal={() => setSplitTerminal((current) => !current)}
              theme={theme}
              onCreateTerminal={() => void createTerminal()}
              onSelectWorkingDirectory={() => void selectTerminalWorkingDirectory()}
              onCloseTerminal={closeTerminal}
              onSelectTerminal={setActiveTerminalId}
              executionOutput={executionOutput}
              runningExecution={runningExecution}
              runtimes={runtimes}
              onRun={() => void runActiveProgram()}
              onStopRun={stopActiveProgram}
              onRerun={() => void runActiveProgram()}
              onClearOutput={() => setExecutionOutput('')}
              onCopyOutput={() => void copyExecutionOutput()}
              onExecutionInput={sendExecutionInput}
              diagnosticCount={diagnosticCount}
              debugOutput={debugOutput}
              debugSession={debugSession}
              debugStopped={debugStopped}
              debugVariables={debugVariables}
              onStartDebug={() => void startDebugging()}
              onStopDebug={stopDebugging}
              onDebugControl={(command) => void controlDebug(command)}
              onDebugInspect={() => void inspectDebugVariables()}
              onDebugEvaluate={(expression) => void evaluateDebugExpression(expression)}
            />
          </section>
          {AI_SIDEBAR_ENABLED && assistantOpen && (
            <React.Suspense fallback={null}>
              <AssistantPanel
                open={assistantOpen}
                width={assistantWidth}
                workspaceOpen={Boolean(workspace)}
                workspaceId={workspace?.agentWorkspaceId ?? null}
                selectedCodeContext={editorSelection}
                onClose={() => setAssistantOpen(false)}
                onApplyChanges={applyAIChanges}
              />
            </React.Suspense>
          )}
        </div>
        <StatusBar
          workspaceName={workspace?.name ?? ''}
        hasActiveFile={Boolean(activeFile)}
          activeLine={cursorPos.line}
          activeColumn={cursorPos.column}
        tabSize={2}
        eol="LF"
          language={activeFile?.lang}
        lspLanguage={activeLspLanguage}
        lspStatus={languageServerStatuses.find((status) => status.language === activeLspLanguage)}
        onRestartLanguageServer={(language) => void restartLanguageServer(language)}
        />
      </main>
      <CommandPalette
        open={paletteOpen}
        query={paletteQuery}
        onQueryChange={setPaletteQuery}
        onExecute={executeCommand}
        onClose={() => setPaletteOpen(false)}
      />
      {confirmSubmitOpen && activePractical && examTimeRemaining !== null && (
        <PracticalConfirmSubmitModal
          exercise={activePractical}
          timeElapsedSeconds={examInitialDuration > 0 ? Math.max(0, examInitialDuration - examTimeRemaining) : 0}
          timeRemainingSeconds={examTimeRemaining}
          visibleEvaluation={practicalResult}
          isDirty={Boolean(activeFile?.isDirty)}
          submitting={submittingPractical}
          onCancel={() => setConfirmSubmitOpen(false)}
          onConfirm={() => void submitPractical('confirmed')}
        />
      )}
      {submissionSummaryAttempt && (
        <PracticalSubmissionResultModal
          attempt={submissionSummaryAttempt}
          hasNextQuestion={Boolean(nextExamQuestion)}
          onClose={() => setSubmissionSummaryAttempt(null)}
          onNextQuestion={() => {
            setSubmissionSummaryAttempt(null);
            if (nextExamQuestion) void startPractical(nextExamQuestion, true);
          }}
          onViewReport={() => {
            setSubmissionSummaryAttempt(null);
            setActivePractical(null);
            setExamTimeRemaining(null);
            setDeveloperPanelOpen(false);
            setHomeView(returnMode);
            setDashboardTab('report');
            showWelcome();
            void refreshPracticalReport();
          }}
        />
      )}
      <aside className={`toast ${toast ? 'show' : ''}`} role="status" aria-live="polite">
        {toast}
      </aside>
    </>
  );
};

export const App: React.FC = () => (
  <AuthGate />
);
