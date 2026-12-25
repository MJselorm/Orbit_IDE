import React from 'react';
import {
  Files,
  GitBranch,
  Home,
  MoreHorizontal,
  Search,
  Settings
} from 'lucide-react';
import type { SidebarView } from '../types/ide';

interface ActivityBarProps {
  view: SidebarView;
  onSelectView: (view: SidebarView, collapse?: boolean) => void;
  onOpenWelcome: () => void;
  onOpenPalette: () => void;
}

export const ActivityBar: React.FC<ActivityBarProps> = ({
  view,
  onSelectView,
  onOpenWelcome,
  onOpenPalette
}) => (
  <nav className="activity-bar" aria-label="Primary navigation">
    <div className="activity-bar-group">
      <button
        type="button"
        className={`activity-bar-btn ${view === 'explorer' ? 'sel' : ''}`}
        onClick={(event) => onSelectView('explorer', event.detail > 1)}
        title="Explorer"
        aria-label="Explorer"
        aria-pressed={view === 'explorer'}
      >
        <Files size={19} strokeWidth={1.7} />
      </button>
      <button
        type="button"
        className={`activity-bar-btn ${view === 'search' ? 'sel' : ''}`}
        onClick={(event) => onSelectView('search', event.detail > 1)}
        title="Search Project (Ctrl+Shift+F)"
        aria-label="Search Project"
        aria-pressed={view === 'search'}
      >
        <Search size={19} strokeWidth={1.7} />
      </button>
      <button
        type="button"
        className={`activity-bar-btn ${view === 'source-control' ? 'sel' : ''}`}
        onClick={(event) => onSelectView('source-control', event.detail > 1)}
        title="Source Control"
        aria-label="Source Control"
        aria-pressed={view === 'source-control'}
      >
        <GitBranch size={19} strokeWidth={1.7} />
      </button>
    </div>
    <div className="activity-bar-group activity-bar-bottom">
      <button
        type="button"
        className={`activity-bar-btn ${view === 'settings' ? 'sel' : ''}`}
        onClick={(event) => onSelectView('settings', event.detail > 1)}
        title="Settings"
        aria-label="Settings"
        aria-pressed={view === 'settings'}
      >
        <Settings size={19} strokeWidth={1.7} />
      </button>
      <button
        type="button"
        className="activity-bar-btn"
        onClick={onOpenWelcome}
        title="Welcome"
        aria-label="Welcome"
      >
        <Home size={18} strokeWidth={1.7} />
      </button>
      <button
        type="button"
        className="activity-bar-btn"
        onClick={onOpenPalette}
        title="Command Palette (Ctrl+Shift+P)"
        aria-label="Command Palette"
      >
        <MoreHorizontal size={19} strokeWidth={1.7} />
      </button>
    </div>
  </nav>
);
