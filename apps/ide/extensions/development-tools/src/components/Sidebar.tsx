import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Files,
  FolderOpen,
  FolderPlus,
  Pencil,
  Search,
  Trash2,
  Undo2
} from 'lucide-react';
import type { SidebarView, TreeNode, WorkspaceFile, WorkspaceSearchResult } from '../types/ide';
import { FileIcon } from './FileIcon';
import { SourceControlPanel } from './SourceControlPanel';

interface SidebarProps {
  open: boolean;
  width: number;
  view: SidebarView;
  projectName: string;
  workspacePath: string;
  isDiskWorkspace: boolean;
  tree: TreeNode[];
  files: Record<string, WorkspaceFile>;
  expandedFolders: Set<string>;
  projectExpanded: boolean;
  activeTab: string;
  theme: 'dark' | 'light';
  minimap: boolean;
  searchQuery: string;
  searchFolder: string;
  searchResults: WorkspaceSearchResult[];
  searchMessage: string;
  onBeforeBranchSwitch: () => boolean;
  onBranchSwitched: () => Promise<void>;
  onToggleProject: () => void;
  onToggleFolder: (id: string) => void;
  onOpenFile: (path: string, line?: number) => void;
  onOpenWorkspace: () => void;
  onOpenFilePicker: () => void;
  onCreateFile: (parentPath?: string) => void;
  onCreateFolder: (parentPath?: string) => void;
  onRenameEntry: (path: string) => void;
  onDeleteEntry: (path: string, isFolder: boolean) => void;
  canUndoDelete: boolean;
  onUndoDelete: () => void;
  onThemeChange: (theme: 'dark' | 'light') => void;
  onToggleMinimap: (enabled: boolean) => void;
  onSearchQueryChange: (query: string) => void;
  onSearchFolderChange: (folder: string) => void;
  onRunSearch: () => void;
  onOpenSearchResult: (result: WorkspaceSearchResult) => void;
  onSearchInFolder: (folder: string) => void;
}

interface ContextMenu {
  path: string;
  isFolder: boolean;
  x: number;
  y: number;
}

interface InstalledExtension {
  id: string;
  name: string;
  version: string;
  permissions: string[];
}

const ExtensionManagement: React.FC = () => {
  const [extensions, setExtensions] = useState<InstalledExtension[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const bridge = window.orbitBridge;
      if (!bridge) throw new Error('Extension management is unavailable outside the desktop app.');
      setExtensions(await bridge.listExtensions());
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load installed extensions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const install = async () => {
    const bridge = window.orbitBridge;
    if (!bridge) {
      setError('Extension management is unavailable outside the desktop app.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await bridge.installExtension();
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to install the extension.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (extensionId: string) => {
    const bridge = window.orbitBridge;
    if (!bridge) {
      setError('Extension management is unavailable outside the desktop app.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await bridge.removeExtension(extensionId);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to remove the extension.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings-group">
      <div className="section-head">EXTENSIONS</div>
      <p className="extension-lifecycle-note">
        Installed extensions are metadata-only; running extension code is not supported.
      </p>
      <button type="button" onClick={() => void install()} disabled={busy}>
        Install from folder…
      </button>
      {loading ? <p>Loading extensions…</p> : extensions.length === 0 ? <p>No extensions installed.</p> : (
        <div className="extension-list">
          {extensions.map((extension) => (
            <article className="extension-item" key={extension.id}>
              <strong>{extension.name}</strong>
              <span>{extension.id} · v{extension.version}</span>
              <span>Permissions: {extension.permissions.length ? extension.permissions.join(', ') : 'none'}</span>
              <button type="button" onClick={() => void remove(extension.id)} disabled={busy}>
                Remove
              </button>
            </article>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  width,
  view,
  projectName,
  workspacePath,
  isDiskWorkspace,
  tree,
  files,
  expandedFolders,
  projectExpanded,
  activeTab,
  theme,
  minimap,
  onBeforeBranchSwitch,
  onBranchSwitched,
  onToggleProject,
  onToggleFolder,
  onOpenFile,
  onOpenWorkspace,
  onOpenFilePicker,
  onCreateFile,
  onCreateFolder,
  onRenameEntry,
  onDeleteEntry,
  canUndoDelete,
  onUndoDelete,
  onThemeChange,
  onToggleMinimap,
  searchQuery,
  searchFolder,
  searchResults,
  searchMessage,
  onSearchQueryChange,
  onSearchFolderChange,
  onRunSearch,
  onOpenSearchResult,
  onSearchInFolder
}) => {
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);

  const showContextMenu = (event: React.MouseEvent, path: string, isFolder: boolean) => {
    if (!isDiskWorkspace) return;
    event.preventDefault();
    setContextMenu({ path, isFolder, x: event.clientX, y: event.clientY });
  };

  const renderTreeNodes = (nodes: TreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      const guides = Array.from({ length: depth }, (_, index) => (
        <span key={index} className="tree-guide" />
      ));

      if (node.type === 'folder') {
        const isOpen = expandedFolders.has(node.id);
        return (
          <React.Fragment key={node.id}>
            <button
              type="button"
              className="tree-row"
              onClick={() => onToggleFolder(node.id)}
              onContextMenu={(event) => showContextMenu(event, node.id, true)}
              style={{ paddingLeft: 6 }}
            >
              <span className="tree-guides">{guides}</span>
              <span className={`tree-chev ${isOpen ? 'open' : ''}`}>
                <ChevronRight size={12} strokeWidth={1.8} />
              </span>
              <span className="tree-label">{node.name}</span>
            </button>
            {isOpen && node.children ? renderTreeNodes(node.children, depth + 1) : null}
          </React.Fragment>
        );
      }

      const file = files[node.path];
      if (!file) return null;
      return (
        <button
          key={node.path}
          type="button"
          className={`tree-row ${activeTab === node.path ? 'current' : ''} ${file.isDirty ? 'dirty-name' : ''}`}
          onClick={() => onOpenFile(node.path)}
          onContextMenu={(event) => showContextMenu(event, node.path, false)}
          style={{ paddingLeft: 6 }}
        >
          <span className="tree-guides">{guides}</span>
          <span className="tree-chev" style={{ visibility: 'hidden' }}>
            <ChevronRight size={12} />
          </span>
          <FileIcon filename={file.name} />
          <span className="tree-label">{file.name}</span>
          {file.isDirty && <span className="dirty-indicator" title="Unsaved changes" />}
        </button>
      );
    });

  const renderSettings = () => (
    <>
      <div className="section-head">SETTINGS</div>
      <div className="settings-group">
        <label>
          Color Theme
          <select
            data-theme-select
            value={theme}
            onChange={(event) => onThemeChange(event.target.value as 'dark' | 'light')}
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </label>
        <label className="inline">
          <input
            type="checkbox"
            checked={minimap}
            onChange={(event) => onToggleMinimap(event.target.checked)}
          />
          Show Editor Minimap
        </label>
      </div>
      <ExtensionManagement />
    </>
  );

  const renderExplorer = () => (
    <>
      <div className="explorer-toolbar">
        <button
          type="button"
          className={`section-head ${projectExpanded ? '' : 'collapsed'}`}
          onClick={onToggleProject}
          title={workspacePath || 'No workspace folder open'}
        >
          <ChevronDown size={12} strokeWidth={1.9} />
          <span>{projectName.toUpperCase()}</span>
        </button>
        <div className="explorer-actions">
          <button type="button" onClick={onOpenWorkspace} title="Open workspace folder">
            <FolderOpen size={14} />
          </button>
          <button type="button" onClick={onOpenFilePicker} title="Open file">
            <Files size={14} />
          </button>
          <button type="button" onClick={() => onCreateFile()} title="New file">
            <FilePlus2 size={14} />
          </button>
          <button
            type="button"
            onClick={() => onCreateFolder()}
            title="New folder"
            disabled={!isDiskWorkspace}
          >
            <FolderPlus size={14} />
          </button>
        </div>
      </div>
      {workspacePath && <div className="workspace-path" title={workspacePath}>{workspacePath}</div>}
      {projectExpanded && (
        <div className="tree">
          {tree.length ? (
            renderTreeNodes(tree)
          ) : (
            <p className="sidebar-empty">
              {isDiskWorkspace ? 'This folder has no visible files.' : 'Open a folder to browse files.'}
            </p>
          )}
        </div>
      )}
    </>
  );

  const renderSearch = () => (
    <div className="side-panel-pad project-search">
      <div className="section-head">SEARCH</div>
      <input
        className="side-input"
        value={searchQuery}
        disabled={!isDiskWorkspace}
        placeholder="Search files and contents"
        onChange={(event) => onSearchQueryChange(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') onRunSearch(); }}
      />
      <input
        className="side-input"
        value={searchFolder}
        disabled={!isDiskWorkspace}
        placeholder="Folder scope (optional, e.g. src)"
        onChange={(event) => onSearchFolderChange(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') onRunSearch(); }}
      />
      <button type="button" className="search-submit" disabled={!isDiskWorkspace || !searchQuery.trim()} onClick={onRunSearch}>
        <Search size={14} /> Search Project
      </button>
      {searchMessage && <p className="sidebar-empty">{searchMessage}</p>}
      <div className="search-results">
        {searchResults.map((result, index) => (
          <button type="button" className="search-result" key={`${result.path}-${result.kind}-${result.line ?? index}`} onClick={() => onOpenSearchResult(result)}>
            <FileIcon filename={result.path.split('/').pop() ?? result.path} />
            <span><b>{result.path}{result.line ? `:${result.line}` : ''}</b>{result.preview && <small>{result.preview}</small>}</span>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <aside
      className={`sidebar ${open ? '' : 'collapsed-panel'}`}
      style={{ width: open ? width : 0 }}
      aria-hidden={!open}
    >
      <div className="side-scroll" onClick={() => contextMenu && setContextMenu(null)}>
        {view === 'settings' ? renderSettings() : view === 'search' ? renderSearch() : view === 'source-control' ? (
          <SourceControlPanel
            workspacePath={workspacePath}
            onBeforeBranchSwitch={onBeforeBranchSwitch}
            onBranchSwitched={onBranchSwitched}
          />
        ) : renderExplorer()}
        {contextMenu && (
          <div
            className="file-context-menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(event) => event.stopPropagation()}
          >
            {contextMenu.isFolder && (
              <>
                <button type="button" onClick={() => { onCreateFile(contextMenu.path); setContextMenu(null); }}>
                  <FilePlus2 size={13} /> New File
                </button>
                <button type="button" onClick={() => { onCreateFolder(contextMenu.path); setContextMenu(null); }}>
                  <FolderPlus size={13} /> New Folder
                </button>
                <button type="button" onClick={() => { onSearchInFolder(contextMenu.path); setContextMenu(null); }}>
                  <Search size={13} /> Search in Folder
                </button>
              </>
            )}
            <button type="button" onClick={() => { onUndoDelete(); setContextMenu(null); }} disabled={!canUndoDelete}>
              <Undo2 size={13} /> Undo Delete
            </button>
            <button type="button" onClick={() => { onRenameEntry(contextMenu.path); setContextMenu(null); }}>
              <Pencil size={13} /> Rename
            </button>
            <button type="button" onClick={() => { onDeleteEntry(contextMenu.path, contextMenu.isFolder); setContextMenu(null); }}>
              <Trash2 size={13} /> Delete
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
