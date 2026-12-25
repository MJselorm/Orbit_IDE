import React, { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

interface TerminalViewProps { id: string; active: boolean; visible: boolean; theme: 'dark' | 'light'; }

export const TerminalView: React.FC<TerminalViewProps> = ({ id, active, visible, theme }) => {
  const host = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal | null>(null);
  const fit = useRef<FitAddon | null>(null);
  useEffect(() => {
    if (!host.current || !window.orbitBridge) return;
    const xterm = new Terminal({ cursorBlink: true, scrollback: 10000, rightClickSelectsWord: true, fontSize: 12, fontFamily: "'JetBrains Mono', Consolas, monospace", theme: theme === 'dark' ? { background: '#181818', foreground: '#cccccc' } : { background: '#f3f3f3', foreground: '#333333' } });
    const addon = new FitAddon(); xterm.loadAddon(addon); xterm.open(host.current); addon.fit();
    terminal.current = xterm; fit.current = addon;
    const resize = () => { addon.fit(); window.orbitBridge?.resizeTerminal(id, xterm.cols, xterm.rows); };
    const observer = new ResizeObserver(resize); observer.observe(host.current);
    const input = xterm.onData((data) => window.orbitBridge?.writeTerminal(id, data));
    xterm.attachCustomKeyEventHandler((event) => {
      if (event.type !== 'keydown' || !event.ctrlKey || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'v') return true;
      event.preventDefault();
      void window.orbitBridge?.readClipboardText()
        .then((text) => { if (text) xterm.paste(text); })
        .catch((error: unknown) => { console.error('Unable to paste clipboard text into the terminal.', error); });
      return false;
    });
    const offData = window.orbitBridge.onTerminalData(({ id: incoming, data }) => { if (incoming === id) xterm.write(data); });
    const offExit = window.orbitBridge.onTerminalExit(({ id: incoming, exitCode }) => { if (incoming === id) xterm.writeln(`\r\n[Process exited with code ${exitCode}]`); });
    resize();
    void window.orbitBridge.startTerminal(id)
      .then((output) => {
        if (output) xterm.write(output);
        window.orbitBridge?.attachTerminal(id);
      })
      .catch((error: unknown) => { console.error('Unable to attach to the terminal session.', error); });
    return () => { observer.disconnect(); input.dispose(); offData(); offExit(); xterm.dispose(); };
  }, [id]);
  useEffect(() => {
    if (!terminal.current) return;
    terminal.current.options.theme = theme === 'dark'
      ? { background: '#181818', foreground: '#cccccc', cursor: '#cccccc', selectionBackground: '#264f78' }
      : { background: '#f3f3f3', foreground: '#333333', cursor: '#333333', selectionBackground: '#add6ff' };
  }, [theme]);
  useEffect(() => { if (active) requestAnimationFrame(() => { fit.current?.fit(); terminal.current?.focus(); }); }, [active]);
  return <div className={`xterm-host ${visible ? '' : 'hidden'}`} ref={host} />;
};
