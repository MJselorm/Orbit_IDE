import React from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock3,
  Code2,
  Command,
  FileCode2,
  FolderOpen,
  FolderPlus,
  Hammer,
  LogIn,
  Terminal,
  X
} from 'lucide-react';
import type { OrbitRecentWorkspace } from '../types/bridge';

interface WelcomeViewProps {
  workspaceName?: string;
  workspacePath?: string;
  recentWorkspaces: OrbitRecentWorkspace[];
  examCount: number;
  questionCount: number;
  courseCount: number;
  onOpenWorkspace: () => void;
  onCreateWorkspace: () => void;
  onOpenFile: () => void;
  onOpenRecentWorkspace: (workspacePath: string) => void;
  onCloseWorkspace: () => void;
  onOpenSample: () => void;
  onOpenTerminal: () => void;
  onOpenPalette: () => void;
  onOpenAuth: () => void;
  onOpenPracticalExams: () => void;
  onOpenPracticeMode: () => void;
  onOpenExamBuilder: () => void;
}

export const WelcomeView: React.FC<WelcomeViewProps> = ({
  workspaceName,
  workspacePath,
  recentWorkspaces,
  examCount,
  questionCount,
  courseCount,
  onOpenWorkspace,
  onCreateWorkspace,
  onOpenFile,
  onOpenRecentWorkspace,
  onCloseWorkspace,
  onOpenSample,
  onOpenTerminal,
  onOpenPalette,
  onOpenAuth,
  onOpenPracticalExams,
  onOpenPracticeMode,
  onOpenExamBuilder
}) => {
  const formatOpenedAt = (openedAt: number) => {
    const date = new Date(openedAt);
    return Number.isNaN(date.valueOf()) ? '' : date.toLocaleDateString();
  };

  return (
    <section className="welcome">
      <div className="welcome-inner">
        <div className="welcome-hero">
          <div className="welcome-mark">O</div>
          <div>
            <h1>{workspaceName ?? 'Welcome to Orbit'}</h1>
            <p>{workspacePath ?? 'Open a folder, edit code, or launch a practical session.'}</p>
          </div>
          <button type="button" className="welcome-auth-link" onClick={onOpenAuth}>
            <LogIn size={15} aria-hidden="true" />
            <span>Sign in / Create account</span>
          </button>
        </div>

        <div className="welcome-grid">
          <div className="welcome-col">
            <h2>Start</h2>
            <div className="welcome-actions">
              <button type="button" className="welcome-action" onClick={onOpenWorkspace}>
                <FolderOpen size={16} strokeWidth={1.7} />
                <div><b>Open Existing Project</b><span>Select a project folder already on this device</span></div>
              </button>
              <button type="button" className="welcome-action" onClick={onCreateWorkspace}>
                <FolderPlus size={16} strokeWidth={1.7} />
                <div><b>Create Workspace</b><span>Create and open a new folder</span></div>
              </button>
              <button type="button" className="welcome-action" onClick={onOpenFile}>
                <FileCode2 size={16} strokeWidth={1.7} />
                <div><b>Open File</b><span>Open a source or text file in the editor</span></div>
              </button>
              <button type="button" className="welcome-action" onClick={onOpenSample}>
                <Code2 size={16} strokeWidth={1.7} />
                <div><b>Open Sample Editor</b><span>Preview Monaco with example TypeScript</span></div>
              </button>
              <button type="button" className="welcome-action" onClick={onOpenTerminal} disabled={!workspaceName}>
                <Terminal size={16} strokeWidth={1.7} />
                <div><b>Open Terminal</b><span>{workspaceName ? 'Start a shell in this workspace' : 'Open a workspace to start a shell'}</span></div>
              </button>
              {workspaceName && (
                <button type="button" className="welcome-action" onClick={onCloseWorkspace}>
                  <X size={16} strokeWidth={1.7} />
                  <div><b>Close Workspace</b><span>Return to the welcome screen</span></div>
                </button>
              )}
              <button type="button" className="welcome-action" onClick={onOpenPalette}>
                <Command size={16} strokeWidth={1.7} />
                <div><b>Command Palette</b><span>Open editor commands (Ctrl+Shift+P)</span></div>
              </button>
            </div>
          </div>

          <div className="welcome-col">
            <h2>Recent Projects</h2>
            <div className="recent-list">
              {recentWorkspaces.length ? recentWorkspaces.map((recent) => (
                <button
                  key={recent.path}
                  type="button"
                  className={`recent-card ${recent.path === workspacePath ? 'current' : ''}`}
                  onClick={() => onOpenRecentWorkspace(recent.path)}
                >
                  <span className="recent-card-top">
                    <FolderOpen size={14} />
                    <b>{recent.name}</b>
                    <span className="recent-time"><Clock3 size={11} />{formatOpenedAt(recent.openedAt)}</span>
                  </span>
                  <code>{recent.path}</code>
                </button>
              )) : <p className="sidebar-empty">Projects you open will appear here.</p>}
            </div>
          </div>
        </div>

        <section className="welcome-modes" aria-label="Practical workspaces">
          <h2>Practicals &amp; Exams</h2>
          <div className="welcome-mode-grid">
            <button type="button" className="welcome-mode-card primary" onClick={onOpenPracticalExams}>
              <div className="welcome-mode-icon"><ClipboardCheck size={18} strokeWidth={1.7} /></div>
              <div className="welcome-mode-body">
                <b>Practical Exams</b>
                <span>Enter a timed exam room with hidden-test grading and submission reports.</span>
                <small>{examCount} examination{examCount === 1 ? '' : 's'} available</small>
              </div>
              <span className="welcome-mode-cta">Enter room <ArrowRight size={13} /></span>
            </button>

            <button type="button" className="welcome-mode-card" onClick={onOpenPracticeMode}>
              <div className="welcome-mode-icon"><BookOpen size={18} strokeWidth={1.7} /></div>
              <div className="welcome-mode-body">
                <b>Practice Mode</b>
                <span>Work through questions, run visible tests, and review attempt history.</span>
                <small>{questionCount} question{questionCount === 1 ? '' : 's'}</small>
              </div>
              <span className="welcome-mode-cta">Open <ArrowRight size={13} /></span>
            </button>

            <button type="button" className="welcome-mode-card" onClick={onOpenExamBuilder}>
              <div className="welcome-mode-icon"><Hammer size={18} strokeWidth={1.7} /></div>
              <div className="welcome-mode-body">
                <b>Exam Builder</b>
                <span>Configure institution data, import catalogs, and author questions &amp; tests.</span>
                <small>{courseCount} course{courseCount === 1 ? '' : 's'}</small>
              </div>
              <span className="welcome-mode-cta">Open <ArrowRight size={13} /></span>
            </button>
          </div>
        </section>
      </div>
    </section>
  );
};
