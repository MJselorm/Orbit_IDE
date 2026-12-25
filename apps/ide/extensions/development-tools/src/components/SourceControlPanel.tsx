import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, GitBranch, RefreshCw } from 'lucide-react';
import type { OrbitGitCommit, OrbitGitStatus } from '../types/bridge';

interface SourceControlPanelProps {
  workspacePath: string;
  onBeforeBranchSwitch: () => boolean;
  onBranchSwitched: () => Promise<void>;
}

export const SourceControlPanel: React.FC<SourceControlPanelProps> = ({
  workspacePath,
  onBeforeBranchSwitch,
  onBranchSwitched
}) => {
  const [status, setStatus] = useState<OrbitGitStatus | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [history, setHistory] = useState<OrbitGitCommit[]>([]);
  const [commitMessage, setCommitMessage] = useState('');
  const [branchName, setBranchName] = useState('');
  const [diff, setDiff] = useState<{ path: string; staged: boolean; content: string } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge) {
      setError('Git is available in the Orbit desktop app.');
      return;
    }
    try {
      const [nextStatus, nextBranches, nextHistory] = await Promise.all([
        bridge.getGitStatus(),
        bridge.getGitBranches(),
        bridge.getGitHistory()
      ]);
      setStatus(nextStatus);
      setBranches(nextBranches);
      setHistory(nextHistory);
      setError('');
    } catch (reason) {
      setStatus(null);
      setBranches([]);
      setHistory([]);
      setError(reason instanceof Error ? reason.message : 'Unable to read Git status.');
    }
  }, []);

  useEffect(() => {
    setDiff(null);
    setNotice('');
    void refresh();
  }, [refresh, workspacePath]);

  const runAction = async (action: () => Promise<void>, success: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The Git operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const showDiff = async (relativePath: string, staged: boolean) => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    setDiff({ path: relativePath, staged, content: '' });
    setError('');
    try {
      const content = await bridge.getGitDiff(relativePath, staged);
      setDiff({ path: relativePath, staged, content: content || 'No differences to display.' });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load the file diff.');
      setDiff(null);
    }
  };

  const switchBranch = async (branch: string) => {
    if (!branch || branch === status?.branch || !onBeforeBranchSwitch()) return;
    await runAction(async () => {
      const bridge = window.orbitBridge;
      if (!bridge) throw new Error('Git is available in the Orbit desktop app.');
      await bridge.gitSwitchBranch(branch);
      await onBranchSwitched();
    }, `Switched to ${branch}`);
  };

  const createBranch = async () => {
    if (!onBeforeBranchSwitch()) return;
    await runAction(async () => {
      const bridge = window.orbitBridge;
      if (!bridge) throw new Error('Git is available in the Orbit desktop app.');
      await bridge.gitCreateBranch(branchName);
      setBranchName('');
      await onBranchSwitched();
    }, 'Branch created');
  };

  const changes = status?.changes ?? [];
  const stagedChanges = changes.filter((change) => change.staged);
  const unstagedChanges = changes.filter((change) => change.unstaged || change.untracked);

  return (
    <div className="side-panel-pad source-control">
      <div className="source-control-heading">
        <div className="section-head">SOURCE CONTROL</div>
        <button type="button" className="git-icon-button" onClick={() => void refresh()} title="Refresh Git status" disabled={busy}>
          <RefreshCw size={13} />
        </button>
      </div>

      {error && <p className="git-message git-error" role="alert">{error}</p>}
      {notice && <p className="git-message git-notice" role="status">{notice}</p>}

      {status && (
        <>
          <div className="git-branch-row">
            <GitBranch size={14} />
            <select
              aria-label="Current Git branch"
              value={status.branch}
              disabled={busy || branches.length === 0}
              onChange={(event) => void switchBranch(event.target.value)}
            >
              {!status.branch && <option value="">Detached at {status.head}</option>}
              {branches.map((branch) => <option key={branch} value={branch}>{branch}</option>)}
            </select>
          </div>
          <div className="git-sync-row">
            <span>{status.ahead ? `↑${status.ahead}` : '↑0'} {status.behind ? `↓${status.behind}` : '↓0'}</span>
            <button type="button" className="git-action-button" onClick={() => void runAction(async () => {
              const bridge = window.orbitBridge;
              if (!bridge) throw new Error('Git is available in the Orbit desktop app.');
              await bridge.gitPull();
            }, 'Pull complete')} disabled={busy} title="Fast-forward pull">
              <ArrowDownToLine size={13} /> Pull
            </button>
            <button type="button" className="git-action-button" onClick={() => void runAction(async () => {
              const bridge = window.orbitBridge;
              if (!bridge) throw new Error('Git is available in the Orbit desktop app.');
              await bridge.gitPush();
            }, 'Push complete')} disabled={busy}>
              <ArrowUpFromLine size={13} /> Push
            </button>
          </div>

          <div className="git-group">
            <div className="git-group-heading">
              <span>CHANGES ({unstagedChanges.length})</span>
              <button type="button" onClick={() => void runAction(async () => {
                const bridge = window.orbitBridge;
                if (!bridge) throw new Error('Git is available in the Orbit desktop app.');
                await bridge.gitStage(null);
              }, 'All changes staged')} disabled={busy || unstagedChanges.length === 0}>Stage All</button>
            </div>
            {unstagedChanges.map((change) => (
              <div className="git-file-row" key={`working-${change.path}`}>
                <button type="button" className="git-file-name" onClick={() => void showDiff(change.path, false)} title={`View unstaged diff: ${change.path}`}>
                  <span>{change.path}</span><small>{change.status}</small>
                </button>
                <button type="button" className="git-file-action" onClick={() => void runAction(async () => {
                  const bridge = window.orbitBridge;
                  if (!bridge) throw new Error('Git is available in the Orbit desktop app.');
                  await bridge.gitStage([change.path]);
                }, 'File staged')} disabled={busy} aria-label={`Stage ${change.path}`}>+</button>
              </div>
            ))}
            {unstagedChanges.length === 0 && <p className="git-empty">Working tree clean.</p>}
          </div>

          <div className="git-group">
            <div className="git-group-heading">
              <span>STAGED CHANGES ({stagedChanges.length})</span>
              <button type="button" onClick={() => void runAction(async () => {
                const bridge = window.orbitBridge;
                if (!bridge) throw new Error('Git is available in the Orbit desktop app.');
                await bridge.gitUnstage(null);
              }, 'All changes unstaged')} disabled={busy || stagedChanges.length === 0}>Unstage All</button>
            </div>
            {stagedChanges.map((change) => (
              <div className="git-file-row" key={`staged-${change.path}`}>
                <button type="button" className="git-file-name" onClick={() => void showDiff(change.path, true)} title={`View staged diff: ${change.path}`}>
                  <span>{change.path}</span><small>{change.status}</small>
                </button>
                <button type="button" className="git-file-action" onClick={() => void runAction(async () => {
                  const bridge = window.orbitBridge;
                  if (!bridge) throw new Error('Git is available in the Orbit desktop app.');
                  await bridge.gitUnstage([change.path]);
                }, 'File unstaged')} disabled={busy} aria-label={`Unstage ${change.path}`}>−</button>
              </div>
            ))}
            <textarea
              className="git-commit-message"
              value={commitMessage}
              onChange={(event) => setCommitMessage(event.target.value)}
              placeholder="Commit message"
              aria-label="Commit message"
              disabled={busy}
            />
            <button type="button" className="search-submit" onClick={() => void runAction(async () => {
              const bridge = window.orbitBridge;
              if (!bridge) throw new Error('Git is available in the Orbit desktop app.');
              await bridge.gitCommit(commitMessage);
              setCommitMessage('');
            }, 'Commit created')} disabled={busy || stagedChanges.length === 0 || !commitMessage.trim()}>
              Commit
            </button>
          </div>

          <div className="git-group">
            <div className="git-group-heading"><span>BRANCHES</span></div>
            <div className="git-create-branch">
              <input
                className="side-input"
                value={branchName}
                onChange={(event) => setBranchName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void createBranch();
                  }
                }}
                placeholder="New branch name"
                aria-label="New branch name"
                disabled={busy}
              />
              <button type="button" className="git-action-button" onClick={() => void createBranch()} disabled={busy || !branchName.trim()}>Create</button>
            </div>
          </div>

          {diff && (
            <div className="git-group">
              <div className="git-group-heading">
                <span>{diff.staged ? 'STAGED DIFF' : 'DIFF'} · {diff.path}</span>
                <button type="button" onClick={() => setDiff(null)} aria-label="Close diff">×</button>
              </div>
              <pre className="git-diff">{diff.content}</pre>
            </div>
          )}

          <div className="git-group">
            <div className="git-group-heading"><span>HISTORY ({history.length})</span></div>
            {history.map((commit) => (
              <div className="git-history-item" key={commit.hash} title={`${commit.author} · ${new Date(commit.date).toLocaleString()}`}>
                <code>{commit.shortHash}</code>
                <span>{commit.subject}</span>
              </div>
            ))}
            {history.length === 0 && <p className="git-empty">No commits yet.</p>}
          </div>
        </>
      )}
    </div>
  );
};
