import React, { useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, Lock, Send, X } from 'lucide-react';
import type { OrbitPracticalAttempt, OrbitPracticalEvaluation } from '../types/bridge';
import type { PracticalExercise } from './PracticalDashboard';
import { formatDuration } from '../utils/examLayout';

interface ConfirmSubmitProps {
  exercise: PracticalExercise;
  timeElapsedSeconds: number;
  timeRemainingSeconds: number;
  visibleEvaluation?: OrbitPracticalEvaluation;
  isDirty: boolean;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const PracticalConfirmSubmitModal: React.FC<ConfirmSubmitProps> = ({
  exercise,
  timeElapsedSeconds,
  timeRemainingSeconds,
  visibleEvaluation,
  isDirty,
  submitting,
  onCancel,
  onConfirm
}) => {
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const hiddenCount = exercise.hiddenTestCount ?? 0;

  useEffect(() => {
    confirmRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel, submitting]);

  return (
    <div className="practical-modal-backdrop" role="presentation" onClick={() => !submitting && onCancel()}>
      <div
        className="practical-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="practical-confirm-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="practical-modal-header">
          <div>
            <span className="practical-eyebrow">CONFIRM SUBMISSION</span>
            <h2 id="practical-confirm-title">{exercise.title}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onCancel} disabled={submitting} aria-label="Cancel submission">
            <X size={16} />
          </button>
        </header>
        <div className="practical-modal-body">
          <p className="practical-modal-lead">
            Submitting runs your latest saved workspace file against all visible tests
            {hiddenCount > 0 ? ` and ${hiddenCount} hidden test${hiddenCount === 1 ? '' : 's'}` : ''} in an isolated Python process.
          </p>
          <div className="practical-modal-stats">
            <div><span>Course</span><b>{exercise.course}</b></div>
            <div><span>Marks</span><b>{exercise.marks}</b></div>
            <div><span>Time used</span><b>{formatDuration(timeElapsedSeconds)}</b></div>
            <div><span>Time left</span><b>{formatDuration(timeRemainingSeconds)}</b></div>
          </div>
          <div className="practical-modal-checks">
            {visibleEvaluation ? (
              <div className="practical-check-row ok">
                <CheckCircle2 size={14} />
                <span>Visible tests checked: {visibleEvaluation.visiblePassed}/{visibleEvaluation.visibleTotal} passed</span>
              </div>
            ) : (
              <div className="practical-check-row warn">
                <AlertTriangle size={14} />
                <span>Visible tests have not been run yet. Your solution will still be graded on submission.</span>
              </div>
            )}
            {hiddenCount > 0 && (
              <div className="practical-check-row">
                <Lock size={14} />
                <span>{hiddenCount} hidden test{hiddenCount === 1 ? '' : 's'} will be evaluated privately during submission.</span>
              </div>
            )}
            {isDirty && (
              <div className="practical-check-row ok">
                <Clock3 size={14} />
                <span>Unsaved changes will be saved automatically before grading.</span>
              </div>
            )}
          </div>
        </div>
        <footer className="practical-modal-footer">
          <button type="button" className="practical-workspace-button" onClick={onCancel} disabled={submitting}>
            Keep working
          </button>
          <button
            ref={confirmRef}
            type="button"
            className="practical-submit-primary"
            onClick={onConfirm}
            disabled={submitting}
          >
            <Send size={14} /> {submitting ? 'Grading…' : 'Confirm & submit'}
          </button>
        </footer>
      </div>
    </div>
  );
};

interface SubmissionSummaryProps {
  attempt: OrbitPracticalAttempt;
  hasNextQuestion: boolean;
  onClose: () => void;
  onNextQuestion: () => void;
  onViewReport: () => void;
}

export const PracticalSubmissionResultModal: React.FC<SubmissionSummaryProps> = ({
  attempt,
  hasNextQuestion,
  onClose,
  onNextQuestion,
  onViewReport
}) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="practical-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="practical-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="practical-summary-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="practical-modal-header">
          <div>
            <span className="practical-eyebrow">
              {attempt.reason === 'time-expired' ? 'TIME EXPIRED · AUTO-SUBMITTED' : 'SUBMISSION RECORDED'}
            </span>
            <h2 id="practical-summary-title">{attempt.questionTitle}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close summary">
            <X size={16} />
          </button>
        </header>
        <div className="practical-modal-body">
          <div className={`practical-score-banner ${attempt.percentage >= 80 ? 'strong' : attempt.percentage >= 50 ? 'partial' : 'needs-work'}`}>
            <div>
              <strong>{attempt.score}/{attempt.maxScore}</strong>
              <span>marks ({attempt.percentage}%)</span>
            </div>
            <div className="practical-score-meta">
              <span>Visible: {attempt.visiblePassed}/{attempt.visibleTotal}</span>
              <span>Hidden: {attempt.hiddenPassed}/{attempt.hiddenTotal}</span>
              <span>Time: {formatDuration(attempt.durationSeconds)}</span>
            </div>
          </div>

          {attempt.feedback.length > 0 && (
            <div className="practical-feedback-box">
              <h3>Grading feedback</h3>
              <ul>
                {attempt.feedback.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          )}

          {attempt.results.length > 0 && (
            <div className="practical-summary-tests">
              <h3>Test breakdown</h3>
              <div className="practical-summary-test-list">
                {attempt.results.map((item) => (
                  <div key={item.id} className={`practical-summary-test ${item.passed ? 'passed' : 'failed'}`}>
                    <span>{item.visible ? item.name : `Hidden (${item.name.replace(/^Hidden test /u, '#')})`}</span>
                    <span className="practical-status-pill">{item.status.replaceAll('_', ' ')}</span>
                    <span>{item.scoreAwarded}/{item.maxScore}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <footer className="practical-modal-footer">
          <button ref={closeRef} type="button" className="practical-workspace-button" onClick={onClose}>
            Stay on question
          </button>
          <button type="button" className="practical-workspace-button" onClick={onViewReport}>
            View report
          </button>
          {hasNextQuestion && (
            <button type="button" className="practical-submit-primary" onClick={onNextQuestion}>
              Next question
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
