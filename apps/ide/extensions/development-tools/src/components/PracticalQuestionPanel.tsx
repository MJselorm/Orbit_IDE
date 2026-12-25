import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clock3,
  Lock,
  PanelBottom,
  PanelLeftClose,
  Play,
  RotateCcw,
  Send,
  XCircle
} from 'lucide-react';
import type { PracticalExercise } from './PracticalDashboard';
import type { OrbitPracticalEvaluation, OrbitPracticalTestResult } from '../types/bridge';
import type { ExamLayoutPreset } from '../utils/examLayout';
import { EXAM_LAYOUT_PRESETS } from '../utils/examLayout';

interface PracticalQuestionPanelProps {
  exercise: PracticalExercise;
  questions: PracticalExercise[];
  timeRemaining: number;
  width: number;
  layoutPreset: ExamLayoutPreset;
  developerPanelOpen: boolean;
  onSelectPreset: (preset: ExamLayoutPreset) => void;
  onToggleCollapse: () => void;
  onToggleOutputPanel: () => void;
  onResetLayout: () => void;
  onExit: () => void;
  onRun: () => void;
  onEvaluate: () => void;
  onRequestSubmit: () => void;
  evaluating: boolean;
  submitting: boolean;
  result?: OrbitPracticalEvaluation;
  submittedQuestionIds: Set<string>;
  onNavigate: (exercise: PracticalExercise) => void;
}

function statusLabel(status: OrbitPracticalTestResult['status']): string {
  if (status === 'passed') return 'Passed';
  if (status === 'wrong_answer') return 'Wrong output';
  if (status === 'syntax_error') return 'Syntax error';
  if (status === 'runtime_error') return 'Runtime error';
  if (status === 'timeout') return 'Timed out';
  if (status === 'output_limit') return 'Output limit';
  return 'Execution error';
}

export const PracticalQuestionPanel: React.FC<PracticalQuestionPanelProps> = ({
  exercise,
  questions,
  timeRemaining,
  width,
  layoutPreset,
  developerPanelOpen,
  onSelectPreset,
  onToggleCollapse,
  onToggleOutputPanel,
  onResetLayout,
  onExit,
  onRun,
  onEvaluate,
  onRequestSubmit,
  evaluating,
  submitting,
  result,
  submittedQuestionIds,
  onNavigate
}) => {
  const minutes = Math.floor(timeRemaining / 60).toString().padStart(2, '0');
  const seconds = (timeRemaining % 60).toString().padStart(2, '0');
  const questionIndex = questions.findIndex((question) => question.id === exercise.id);
  const previous = questions[questionIndex - 1];
  const next = questions[questionIndex + 1];
  const hiddenCount = exercise.hiddenTestCount ?? 0;

  const resultByName = new Map<string, OrbitPracticalTestResult>();
  const resultById = new Map<string, OrbitPracticalTestResult>();
  for (const item of result?.results ?? []) {
    if (item.visible) {
      resultById.set(item.id, item);
      resultByName.set(item.name, item);
    }
  }

  return (
    <aside className="practical-question-panel" style={{ width, flex: `0 0 ${width}px` }}>
      <header className="practical-question-header">
        <button type="button" onClick={onExit} title="Back to practical dashboard" aria-label="Back to practical dashboard">
          <ArrowLeft size={15} />
        </button>
        <div>
          <span>{exercise.examination}</span>
          <b>{exercise.course}</b>
        </div>
        <span
          className={`practical-timer ${timeRemaining < 300 ? 'urgent' : ''}`}
          aria-label={`${minutes} minutes ${seconds} seconds remaining`}
        >
          <Clock3 size={14} /> {minutes}:{seconds}
        </span>
      </header>

      <div className="practical-layout-toolbar" aria-label="Exam panel layout controls">
        <div className="practical-preset-group" role="group" aria-label="Layout presets">
          {(Object.keys(EXAM_LAYOUT_PRESETS) as ExamLayoutPreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              className={layoutPreset === preset ? 'active' : ''}
              onClick={() => onSelectPreset(preset)}
              aria-pressed={layoutPreset === preset}
            >
              {EXAM_LAYOUT_PRESETS[preset].label}
            </button>
          ))}
        </div>
        <div className="practical-layout-actions">
          <button
            type="button"
            className={developerPanelOpen ? 'active' : ''}
            onClick={onToggleOutputPanel}
            title={developerPanelOpen ? 'Hide output panel' : 'Show output panel'}
            aria-label={developerPanelOpen ? 'Hide output panel' : 'Show output panel'}
          >
            <PanelBottom size={13} />
          </button>
          <button
            type="button"
            onClick={onResetLayout}
            title="Reset exam layout"
            aria-label="Reset exam layout"
          >
            <RotateCcw size={12} />
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse question panel"
            aria-label="Collapse question panel"
          >
            <PanelLeftClose size={13} />
          </button>
        </div>
      </div>

      <div className="practical-question-scroll">
        <div className="practical-question-meta">
          <span>{exercise.topic} · {exercise.level}</span>
          <span className="practical-marks-pill">{exercise.marks} marks</span>
        </div>

        {questions.length > 1 && (
          <nav className="practical-question-navigation" aria-label="Question navigation">
            <button type="button" disabled={!previous} onClick={() => previous && onNavigate(previous)}>
              <ChevronLeft size={14} /> Prev
            </button>
            <span>
              Q{questionIndex + 1}/{questions.length}
              {submittedQuestionIds.has(exercise.id) && <em className="practical-submitted-dot" title="Submitted in this session"> · Submitted</em>}
            </span>
            <button type="button" disabled={!next} onClick={() => next && onNavigate(next)}>
              Next <ChevronRight size={14} />
            </button>
          </nav>
        )}

        <h1>{exercise.title}</h1>
        <p className="practical-problem-statement">{exercise.description}</p>

        {exercise.constraints.length > 0 && (
          <section>
            <h2>Requirements</h2>
            <ul>{exercise.constraints.map((constraint) => <li key={constraint}>{constraint}</li>)}</ul>
          </section>
        )}

        {(exercise.sampleInput || exercise.sampleOutput) && (
          <section>
            <h2>Sample</h2>
            <div className="practical-sample"><span>INPUT</span><pre>{exercise.sampleInput || '(empty)'}</pre></div>
            <div className="practical-sample"><span>EXPECTED OUTPUT</span><pre>{exercise.sampleOutput}</pre></div>
          </section>
        )}

        {exercise.gradingCriteria.length > 0 && (
          <section>
            <h2>Grading criteria</h2>
            <ul>{exercise.gradingCriteria.map((criterion) => <li key={criterion}>{criterion}</li>)}</ul>
          </section>
        )}

        <section>
          <div className="practical-section-heading">
            <h2>Visible test cases ({exercise.visibleTests.length})</h2>
            {hiddenCount > 0 && (
              <span className="practical-hidden-badge" title="Hidden test cases are evaluated privately on submission">
                <Lock size={11} /> {hiddenCount} hidden
              </span>
            )}
          </div>
          <p className="practical-test-help">
            Visible tests run in an isolated Python process. Hidden tests are evaluated only when you submit.
          </p>
          <div className="practical-test-list">
            {exercise.visibleTests.map((test, idx) => {
              const outcome = (test.id && resultById.get(test.id)) || resultByName.get(test.name);
              const stateClass = outcome ? (outcome.passed ? 'passed' : 'failed') : '';
              return (
                <article key={test.id || `${test.name}-${idx}`} className={`practical-test-case ${stateClass}`}>
                  <h3>
                    {outcome ? (
                      outcome.passed ? <CheckCircle2 size={13} /> : outcome.status === 'timeout' ? <AlertCircle size={13} /> : <XCircle size={13} />
                    ) : (
                      <CircleDot size={12} />
                    )}
                    <span className="practical-test-name">{test.name}</span>
                    {outcome && (
                      <span className="practical-test-outcome">
                        {statusLabel(outcome.status)} · {outcome.durationMs}ms
                      </span>
                    )}
                  </h3>
                  <div><span>INPUT</span><pre>{test.input || '(empty)'}</pre></div>
                  <div><span>EXPECTED</span><pre>{test.expectedOutput}</pre></div>
                  {outcome && !outcome.passed && (
                    <>
                      {outcome.actualOutput !== undefined && (
                        <div><span>ACTUAL</span><pre>{outcome.actualOutput || '(empty)'}</pre></div>
                      )}
                      {outcome.error && (
                        <div className="practical-test-error"><span>ERROR</span><pre>{outcome.error.trim()}</pre></div>
                      )}
                    </>
                  )}
                </article>
              );
            })}
            {!exercise.visibleTests.length && (
              <p className="practical-test-help">No visible test fixtures configured for this question.</p>
            )}
          </div>
        </section>

        <div className="practical-language-note">
          <Check size={13} /> Python 3 · isolated temp runner · autosave enabled
        </div>
      </div>

      {result && (
        <div className={`practical-result ${result.passed === result.total && result.total > 0 ? 'all-passed' : ''}`} role="status">
          <span>
            {result.mode === 'visible'
              ? `Visible: ${result.visiblePassed}/${result.visibleTotal} passed`
              : `Total: ${result.passed}/${result.total} passed · ${result.score}/${result.maxScore} marks`}
          </span>
          {result.hiddenDeferredCount > 0 && (
            <small>{result.hiddenDeferredCount} hidden on submit</small>
          )}
        </div>
      )}

      <footer className="practical-question-actions">
        <button type="button" className="practical-action-secondary" onClick={onRun} disabled={submitting} title="Run active file in output panel">
          <Play size={13} /> Run
        </button>
        <button type="button" className="practical-run-button" onClick={onEvaluate} disabled={evaluating || submitting}>
          {evaluating ? 'Testing…' : 'Run tests'}
        </button>
        <button
          type="button"
          className="practical-submit-button"
          onClick={onRequestSubmit}
          disabled={submitting || evaluating}
          title="Confirm and submit for full visible + hidden grading"
        >
          <Send size={13} /> {submitting ? 'Grading…' : 'Submit'}
        </button>
      </footer>
    </aside>
  );
};
