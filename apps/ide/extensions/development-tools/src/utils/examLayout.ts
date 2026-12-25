export type ExamLayoutPreset = 'compact' | 'balanced' | 'focused';

export interface ExamLayoutPrefs {
  preset: ExamLayoutPreset;
  questionPanelWidth: number;
  questionPanelCollapsed: boolean;
  developerPanelHeight: number;
  developerPanelOpen: boolean;
}

export const EXAM_LAYOUT_STORAGE_KEY = 'orbit.practical.layout.v1';

export const EXAM_LAYOUT_PRESETS: Record<ExamLayoutPreset, {
  label: string;
  questionPanelWidth: number;
  developerPanelHeight: number;
  developerPanelOpen: boolean;
}> = {
  compact: {
    label: 'Compact',
    questionPanelWidth: 300,
    developerPanelHeight: 165,
    developerPanelOpen: true
  },
  balanced: {
    label: 'Balanced',
    questionPanelWidth: 380,
    developerPanelHeight: 220,
    developerPanelOpen: true
  },
  focused: {
    label: 'Focused',
    questionPanelWidth: 440,
    developerPanelHeight: 150,
    developerPanelOpen: false
  }
};

export const MIN_QUESTION_PANEL_WIDTH = 260;
export const MAX_QUESTION_PANEL_WIDTH = 560;
export const MIN_EDITOR_WIDTH = 340;
export const MIN_DEVELOPER_PANEL_HEIGHT = 120;
export const MAX_DEVELOPER_PANEL_HEIGHT = 420;

export function getMaxQuestionPanelWidth(viewportWidth: number, sidebarWidth = 0): number {
  const activityBarWidth = 48;
  const available = viewportWidth - activityBarWidth - sidebarWidth - MIN_EDITOR_WIDTH;
  return Math.max(MIN_QUESTION_PANEL_WIDTH, Math.min(MAX_QUESTION_PANEL_WIDTH, available));
}

export function clampQuestionPanelWidth(width: number, viewportWidth: number, sidebarWidth = 0): number {
  const maxWidth = getMaxQuestionPanelWidth(viewportWidth, sidebarWidth);
  if (!Number.isFinite(width)) return Math.min(380, maxWidth);
  return Math.round(Math.max(MIN_QUESTION_PANEL_WIDTH, Math.min(maxWidth, width)));
}

export function clampDeveloperPanelHeight(height: number, viewportHeight: number): number {
  const maxForViewport = Math.max(MIN_DEVELOPER_PANEL_HEIGHT, Math.min(MAX_DEVELOPER_PANEL_HEIGHT, viewportHeight - 280));
  if (!Number.isFinite(height)) return Math.min(220, maxForViewport);
  return Math.round(Math.max(MIN_DEVELOPER_PANEL_HEIGHT, Math.min(maxForViewport, height)));
}

export function defaultExamLayoutPrefs(): ExamLayoutPrefs {
  return {
    preset: 'balanced',
    questionPanelWidth: EXAM_LAYOUT_PRESETS.balanced.questionPanelWidth,
    questionPanelCollapsed: false,
    developerPanelHeight: EXAM_LAYOUT_PRESETS.balanced.developerPanelHeight,
    developerPanelOpen: true
  };
}

export function readExamLayoutPrefs(): ExamLayoutPrefs {
  const fallback = defaultExamLayoutPrefs();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(EXAM_LAYOUT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ExamLayoutPrefs>;
    const preset: ExamLayoutPreset =
      parsed.preset === 'compact' || parsed.preset === 'balanced' || parsed.preset === 'focused'
        ? parsed.preset
        : 'balanced';
    return {
      preset,
      questionPanelWidth: clampQuestionPanelWidth(
        Number(parsed.questionPanelWidth ?? fallback.questionPanelWidth),
        window.innerWidth
      ),
      questionPanelCollapsed: Boolean(parsed.questionPanelCollapsed),
      developerPanelHeight: clampDeveloperPanelHeight(
        Number(parsed.developerPanelHeight ?? fallback.developerPanelHeight),
        window.innerHeight
      ),
      developerPanelOpen: typeof parsed.developerPanelOpen === 'boolean' ? parsed.developerPanelOpen : true
    };
  } catch {
    return fallback;
  }
}

export function saveExamLayoutPrefs(prefs: ExamLayoutPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EXAM_LAYOUT_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or privacy restrictions.
  }
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(Number(seconds) || 0));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}
