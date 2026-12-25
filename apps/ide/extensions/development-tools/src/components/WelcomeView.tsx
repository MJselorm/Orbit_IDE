import React from 'react';
import { Code2, Clock3, Command, FolderOpen, FolderPlus, Terminal, X } from 'lucide-react';
import type { OrbitRecentWorkspace } from '../types/bridge';

interface WelcomeViewProps {
  workspaceName?: string;
  workspacePath?: string;
  recentWorkspaces: OrbitRecentWorkspace[];
  onOpenWorkspace: () => void;
  onCreateWorkspace: () => void;
  onOpenRecentWorkspace: (workspacePath: string) => void;
  onCloseWorkspace: () => void;
  onOpenSample: () => void;
  onOpenTerminal: () => void;
  onOpenPalette: () => void;
}

export const WelcomeView: React.FC<WelcomeViewProps> = ({
  workspaceName,
  workspacePath,
  recentWorkspaces,
  onOpenWorkspace,
  onCreateWorkspace,
  onOpenRecentWorkspace,
  onCloseWorkspace,
  onOpenSample,
  onOpenTerminal,
  onOpenPalette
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
            <p>{workspacePath ?? 'Open a folder to browse and edit project files.'}</p>
          </div>
        </div>
        <div className="welcome-grid">
          <div className="welcome-col">
            <h2>Workspace</h2>
            <div className="welcome-actions">
              <button type="button" className="welcome-action" onClick={onOpenWorkspace}>
                <FolderOpen size={16} strokeWidth={1.7} />
                <div><b>Open Existing Project</b><span>Select a project folder already on this device</span></div>
              </button>
              <button type="button" className="welcome-action" onClick={onCreateWorkspace}>
                <FolderPlus size={16} strokeWidth={1.7} />
                <div><b>Create Workspace</b><span>Create and open a new folder</span></div>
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
                  <span className="recent-card-top"><FolderOpen size={14} /><b>{recent.name}</b><span className="recent-time"><Clock3 size={11} />{formatOpenedAt(recent.openedAt)}</span></span>
                  <code>{recent.path}</code>
                </button>
              )) : <p className="sidebar-empty">Projects you open will appear here.</p>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
