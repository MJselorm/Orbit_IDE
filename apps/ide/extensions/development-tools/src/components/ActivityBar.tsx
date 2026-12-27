import React, { useEffect, useRef, useState } from 'react';
import {
  Files,
  GitBranch,
  Home,
  LogIn,
  LogOut,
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
  authUser: { name?: string | null; email?: string | null } | null;
  onSignIn: () => void;
  onLogout: () => void;
  logoutError: string | null;
  loggingOut: boolean;
}

export const ActivityBar: React.FC<ActivityBarProps> = ({
  view,
  onSelectView,
  onOpenWelcome,
  onOpenPalette,
  onSignIn,
  authUser,
  onLogout,
  logoutError,
  loggingOut
}) => {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const accountName = authUser?.name?.trim() || authUser?.email || 'Not signed in';
  const accountInitial = authUser ? accountName.charAt(0).toUpperCase() : '?';

  useEffect(() => {
    if (!accountMenuOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !accountMenuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [accountMenuOpen]);

  return (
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
        <div className="activity-account" ref={accountMenuRef}>
          {accountMenuOpen && (
            <section className="activity-account-menu" role="dialog" aria-label="Account menu">
              <div className="activity-account-profile">
                <span className="activity-account-name">{accountName}</span>
                {authUser?.email && authUser.email !== accountName && (
                  <span className="activity-account-email">{authUser.email}</span>
                )}
              </div>
              <button
                type="button"
                className="activity-account-action"
                onClick={() => {
                  setAccountMenuOpen(false);
                  onSelectView('settings');
                }}
              >
                <Settings size={15} aria-hidden="true" />
                <span>Settings</span>
              </button>
              {authUser ? (
                <button
                  type="button"
                  className="activity-account-action"
                  disabled={loggingOut}
                  onClick={onLogout}
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span>{loggingOut ? 'Signing out…' : 'Sign out'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="activity-account-action"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onSignIn();
                  }}
                >
                  <LogIn size={15} aria-hidden="true" />
                  <span>Sign in to run code and tests</span>
                </button>
              )}
              {logoutError && <p className="activity-account-error" role="status">{logoutError}</p>}
            </section>
          )}
          <button
            type="button"
            className={`activity-bar-btn activity-account-trigger ${accountMenuOpen ? 'sel' : ''}`}
            onClick={() => setAccountMenuOpen((open) => !open)}
            title={authUser ? 'Account' : 'Sign in to run code and tests'}
            aria-label="Account menu"
            aria-haspopup="dialog"
            aria-expanded={accountMenuOpen}
          >
            <span className="activity-account-avatar" aria-hidden="true">
              {accountInitial}
            </span>
          </button>
        </div>
      </div>
    </nav>
  );
};
