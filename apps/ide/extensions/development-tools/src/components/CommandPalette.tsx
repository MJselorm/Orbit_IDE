import React from 'react';
import { FilePlus2, FolderOpen, FolderPlus, Home, Palette, PanelBottom, PanelLeft, Play, Save, SaveAll, Search, Terminal, X } from 'lucide-react';

export interface CommandItem {
  id: string;
  label: string;
  kbd?: string;
  icon: 'folder' | 'folder-plus' | 'file' | 'save' | 'save-as' | 'sidebar' | 'panel' | 'theme' | 'home' | 'close' | 'run' | 'terminal';
}

const COMMANDS: CommandItem[] = [
  { id: 'open-folder', label: 'File: Open Existing Project', icon: 'folder' },
  { id: 'create-workspace', label: 'File: Create Workspace', icon: 'folder-plus' },
  { id: 'close-workspace', label: 'File: Close Workspace', icon: 'close' },
  { id: 'open-file', label: 'File: Open File', icon: 'file', kbd: 'Ctrl+O' },
  { id: 'save', label: 'File: Save', icon: 'save', kbd: 'Ctrl+S' },
  { id: 'save-as', label: 'File: Save As', icon: 'save-as', kbd: 'Ctrl+Shift+S' },
  { id: 'sidebar', label: 'View: Toggle Explorer', icon: 'sidebar', kbd: 'Ctrl+B' },
  { id: 'developer-panel', label: 'View: Toggle Developer Panel', icon: 'panel', kbd: 'Ctrl+J' },
  { id: 'terminal', label: 'Terminal: New Terminal', icon: 'terminal', kbd: 'Ctrl+Shift+`' },
  { id: 'welcome', label: 'View: Show Welcome', icon: 'home' },
  { id: 'theme', label: 'Preferences: Toggle Color Theme', icon: 'theme' }
  , { id: 'run', label: 'Run: Run Active File', icon: 'run', kbd: 'Ctrl+F5' }
];

interface CommandPaletteProps {
  open: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  onExecute: (id: string) => void;
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  query,
  onQueryChange,
  onExecute,
  onClose
}) => {
  if (!open) return null;
  const filtered = COMMANDS.filter((command) =>
    command.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const iconFor = (icon: CommandItem['icon']) => {
    switch (icon) {
      case 'folder':
        return <FolderOpen size={14} />;
      case 'folder-plus':
        return <FolderPlus size={14} />;
      case 'file':
        return <FilePlus2 size={14} />;
      case 'save':
        return <Save size={14} />;
      case 'save-as':
        return <SaveAll size={14} />;
      case 'sidebar':
        return <PanelLeft size={14} />;
      case 'panel':
        return <PanelBottom size={14} />;
      case 'theme':
        return <Palette size={14} />;
      case 'home':
        return <Home size={14} />;
      case 'close':
        return <X size={14} />;
      case 'run':
        return <Play size={14} />;
      case 'terminal':
        return <Terminal size={14} />;
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <section className="palette" onClick={(event) => event.stopPropagation()}>
        <div className="palette-input-row">
          <Search size={14} />
          <input
            id="palette-input"
            autoFocus
            placeholder="Type a command..."
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && filtered[0]) {
                onExecute(filtered[0].id);
              }
            }}
          />
        </div>
        <div className="palette-list">
          {filtered.length ? (
            filtered.map((command) => (
              <button
                key={command.id}
                type="button"
                className="palette-item"
                onClick={() => onExecute(command.id)}
              >
                {iconFor(command.icon)}
                <span>{command.label}</span>
                {command.kbd && <kbd>{command.kbd}</kbd>}
              </button>
            ))
          ) : (
            <p className="sidebar-empty">No matching commands.</p>
          )}
        </div>
      </section>
    </div>
  );
};
