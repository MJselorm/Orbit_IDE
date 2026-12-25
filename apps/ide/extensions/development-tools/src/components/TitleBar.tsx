import React from 'react';
import { PanelBottom, PanelLeft, Settings } from 'lucide-react';

interface TitleBarProps {
  title: string;
  hasWco: boolean;
  sidebarOpen: boolean;
  isSettingsActive: boolean;
  developerPanelOpen: boolean;
  onToggleSidebar: () => void;
  onToggleDeveloperPanel: () => void;
  onOpenSettings: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  title,
  hasWco,
  sidebarOpen,
  isSettingsActive,
  developerPanelOpen,
  onToggleSidebar,
  onToggleDeveloperPanel,
  onOpenSettings
}) => (
  <header className={`title ${hasWco ? 'has-wco' : ''}`}>
    <div className="title-center">
      <b>{title}</b>
    </div>
    <div className="title-tools">
      <button
        type="button"
        className={`title-btn ${sidebarOpen ? 'active' : ''}`}
        onClick={onToggleSidebar}
        title="Toggle Explorer (Ctrl+B)"
      >
        <PanelLeft size={15} strokeWidth={1.7} />
      </button>
      <button
        type="button"
        className={`title-btn ${developerPanelOpen ? 'active' : ''}`}
        onClick={onToggleDeveloperPanel}
        title="Toggle Developer Panel (Ctrl+J)"
        aria-pressed={developerPanelOpen}
      >
        <PanelBottom size={15} strokeWidth={1.7} />
      </button>
      <button
        type="button"
        className={`title-btn ${isSettingsActive ? 'active' : ''}`}
        onClick={onOpenSettings}
        title="Settings"
      >
        <Settings size={15} strokeWidth={1.7} />
      </button>
    </div>
  </header>
);
