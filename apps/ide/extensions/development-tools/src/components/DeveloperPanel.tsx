import React, { useState } from 'react';
import { Clipboard, Columns2, Eraser, FolderOpen, Pause, Play, RotateCcw, Square, X } from 'lucide-react';
import { Plus } from 'lucide-react';
import { TerminalView } from './TerminalView';
import type { OrbitTerminalSession } from '../types/bridge';

export type DeveloperPanelView = 'terminal' | 'problems' | 'output' | 'debug';

interface DeveloperPanelProps {
  open: boolean;
  activeView: DeveloperPanelView;
  height: number;
  onSelect: (view: DeveloperPanelView) => void;
  onClose: () => void;
  onResizeStart: () => void;
  sessions: OrbitTerminalSession[];
  activeSessionId?: string;
  splitTerminal: boolean;
  onToggleSplitTerminal: () => void;
  theme: 'dark' | 'light';
  onCreateTerminal: () => void;
  onSelectWorkingDirectory: () => void;
  onCloseTerminal: (id: string) => void;
  onSelectTerminal: (id: string) => void;
  executionOutput: string;
  runningExecution?: { id: string; path: string };
  runtimes: Record<string, string | null>;
  onRun: () => void;
  onStopRun: () => void;
  onRerun: () => void;
  onClearOutput: () => void;
  onCopyOutput: () => void;
  onExecutionInput: (data: string) => void;
  diagnosticCount: number;
  debugOutput: string;
  debugSession?: { id: string; path: string };
  debugStopped: boolean;
  debugVariables: Array<{ scope: string; name: string; value: string; type?: string }>;
  onStartDebug: () => void;
  onStopDebug: () => void;
  onDebugControl: (command: 'continue' | 'pause' | 'next' | 'stepIn' | 'stepOut') => void;
  onDebugInspect: () => void;
  onDebugEvaluate: (expression: string) => void;
}

export const DeveloperPanel: React.FC<DeveloperPanelProps> = ({ open, activeView, height, onSelect, onClose, onResizeStart, sessions, activeSessionId, splitTerminal, onToggleSplitTerminal, theme, onCreateTerminal, onSelectWorkingDirectory, onCloseTerminal, onSelectTerminal, executionOutput, runningExecution, runtimes, onRun, onStopRun, onRerun, onClearOutput, onCopyOutput, onExecutionInput, diagnosticCount, debugOutput, debugSession, debugStopped, debugVariables, onStartDebug, onStopDebug, onDebugControl, onDebugInspect, onDebugEvaluate }) => {
  const [debugInput, setDebugInput] = useState('');
  const [programInput, setProgramInput] = useState('');
  const selectedSession = sessions.find((session) => session.id === activeSessionId) ?? sessions[0];
  const secondarySession = sessions.find((session) => session.id !== selectedSession?.id);
  const visibleSessions = splitTerminal && secondarySession
    ? new Set([selectedSession?.id, secondarySession.id])
    : new Set(selectedSession ? [selectedSession.id] : []);
  const content: Record<DeveloperPanelView, React.ReactNode> = {
    terminal: <div className={`terminal-area ${splitTerminal && secondarySession ? 'split' : ''}`}>{sessions.length ? sessions.map((session) => <TerminalView key={session.id} id={session.id} active={session.id === selectedSession?.id} visible={visibleSessions.has(session.id)} theme={theme} />) : <div className="panel-message">Open a workspace, then create a terminal session.</div>}</div>,
    problems: <div className="panel-message">{diagnosticCount ? `${diagnosticCount} diagnostic${diagnosticCount === 1 ? '' : 's'} in the active file. Use the editor markers for details.` : 'No problems have been reported in the active file.'}</div>,
    output: <div className="execution-output" role="log" aria-live="polite"><pre>{executionOutput || 'Choose a supported source file and click Run to see execution output.'}</pre>{runningExecution && <form className="execution-input" onSubmit={(event) => { event.preventDefault(); if (programInput) { onExecutionInput(`${programInput}\n`); setProgramInput(''); } }}><span>&gt;</span><input aria-label="Program input" value={programInput} onChange={(event) => setProgramInput(event.target.value)} placeholder="Send input to running program" /><button type="submit">Send</button></form>}<div className="runtime-summary">Available: {Object.entries(runtimes).filter(([, command]) => command).map(([name]) => name).join(', ') || 'no supported runtimes detected'}</div></div>,
    debug: <div className="debug-layout">
      <div className="execution-output debug-output" role="log" aria-live="polite">
        <pre>{debugOutput || 'Start debugging a JavaScript file. Click the editor gutter to set breakpoints.'}</pre>
        {debugSession && <form className="debug-repl" onSubmit={(event) => { event.preventDefault(); if (debugInput.trim()) { onDebugEvaluate(debugInput.trim()); setDebugInput(''); } }}>
          <input value={debugInput} onChange={(event) => setDebugInput(event.target.value)} placeholder="Evaluate expression in paused frame" aria-label="Evaluate debug expression" />
          <button type="submit" disabled={!debugInput.trim()}>Evaluate</button>
        </form>}
      </div>
      {debugSession && debugStopped && <div className="debug-variables">
        <div className="debug-variables-heading">VARIABLES <button type="button" onClick={onDebugInspect}>Refresh</button></div>
        {debugVariables.length ? debugVariables.map((variable, index) => (
          <div className="debug-variable" key={`${variable.scope}-${variable.name}-${index}`} title={`${variable.scope}: ${variable.name}`}>
            <span>{variable.name}</span><small>{variable.value}</small>
          </div>
        )) : <p className="panel-message">Pause at a breakpoint and inspect variables.</p>}
      </div>}
    </div>
  };
  return <section className={`bottom ${open ? '' : 'collapsed-panel-v'}`} style={{ height: open ? height : 0 }} aria-label="Developer panel" aria-hidden={!open}>
    <div className="resize-handle-h" onMouseDown={onResizeStart} title="Resize developer panel" />
    <header>
      {(['terminal', 'problems', 'output', 'debug'] as DeveloperPanelView[]).map((view) => <button key={view} type="button" className={activeView === view ? 'on' : ''} onClick={() => onSelect(view)}>{view === 'debug' ? 'DEBUG CONSOLE' : view.toUpperCase()}</button>)}
      {activeView === 'terminal' && <><div className="terminal-tabs">{sessions.map((session, index) => <button key={session.id} type="button" className={session.id === activeSessionId ? 'on' : ''} onClick={() => onSelectTerminal(session.id)} title={session.cwd}>{session.title} {index + 1}<span role="button" tabIndex={0} aria-label={`Terminate terminal ${index + 1}`} onClick={(event) => { event.stopPropagation(); onCloseTerminal(session.id); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onCloseTerminal(session.id); } }}> ×</span></button>)}</div><button type="button" title="Choose terminal working directory" onClick={onSelectWorkingDirectory}><FolderOpen size={14} /></button><button type="button" title="New terminal" onClick={onCreateTerminal}><Plus size={14} /></button><button type="button" title="Run active file" onClick={onRun} disabled={Boolean(runningExecution)}><Play size={14} /></button><button type="button" className={splitTerminal ? 'on' : ''} title={splitTerminal ? 'Close terminal split' : 'Split terminal'} aria-pressed={splitTerminal} onClick={onToggleSplitTerminal} disabled={sessions.length < 2}><Columns2 size={14} /></button></>}
      {activeView === 'output' && <><button type="button" title="Run active file" onClick={onRun} disabled={Boolean(runningExecution)}><Play size={14} /></button><button type="button" title="Rerun active file" onClick={onRerun} disabled={Boolean(runningExecution)}><RotateCcw size={14} /></button><button type="button" title="Copy output" onClick={onCopyOutput} disabled={!executionOutput}><Clipboard size={14} /></button><button type="button" title="Clear output" onClick={onClearOutput} disabled={!executionOutput}><Eraser size={14} /></button>{runningExecution && <button type="button" title="Stop running program" onClick={onStopRun}><Square size={13} /></button>}</>}
      {activeView === 'debug' && <>
        <button type="button" title="Start debugging active JavaScript file" onClick={onStartDebug} disabled={Boolean(debugSession)}><Play size={14} /></button>
        {debugSession && <>
          {debugStopped
            ? <button type="button" title="Continue" onClick={() => onDebugControl('continue')}>▶</button>
            : <button type="button" title="Pause" onClick={() => onDebugControl('pause')}><Pause size={13} /></button>}
          <button type="button" title="Step over" onClick={() => onDebugControl('next')} disabled={!debugStopped}>↷</button>
          <button type="button" title="Step into" onClick={() => onDebugControl('stepIn')} disabled={!debugStopped}>↓</button>
          <button type="button" title="Step out" onClick={() => onDebugControl('stepOut')} disabled={!debugStopped}>↑</button>
          <button type="button" title="Inspect variables" onClick={onDebugInspect} disabled={!debugStopped}>{'{ }'}</button>
          <button type="button" title="Stop debugging" onClick={onStopDebug}><Square size={13} /></button>
        </>}
      </>}
      <span className="bottom-spacer" />
      <button type="button" title="Close developer panel" onClick={onClose}><X size={14} /></button>
    </header>
    {content[activeView]}
  </section>;
};
