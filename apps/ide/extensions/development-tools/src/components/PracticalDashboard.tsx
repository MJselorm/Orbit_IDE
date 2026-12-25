import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock3,
  Code2,
  FolderOpen,
  History,
  Lock,
  Play,
  Plus,
  Target,
  Trash2,
  Upload
} from 'lucide-react';
import type {
  OrbitPracticalAttempt,
  OrbitPracticalCatalog,
  OrbitPracticalReport,
  OrbitPracticalTestCase,
  OrbitRecentWorkspace
} from '../types/bridge';
import { formatDuration } from '../utils/examLayout';

export interface PracticalExercise {
  id: string;
  examinationId: string;
  course: string;
  courseCode?: string;
  examination: string;
  examinationCode?: string;
  topic: string;
  title: string;
  level: string;
  language?: string;
  durationMinutes: number;
  marks: number;
  description: string;
  constraints: string[];
  sampleInput: string;
  sampleOutput: string;
  visibleTests: OrbitPracticalTestCase[];
  hiddenTestCount?: number;
  gradingCriteria: string[];
  starterFiles: Array<{ path: string; content: string }>;
}

export function exercisesFromCatalog(catalog: OrbitPracticalCatalog): PracticalExercise[] {
  return catalog.questions.flatMap((question) => {
    const examination = catalog.examinations.find((item) => item.id === question.examinationId);
    const course = catalog.courses.find((item) => item.id === examination?.courseId);
    if (!examination || !course) return [];
    return [{
      ...question,
      course: course.title,
      courseCode: course.code,
      examination: examination.title,
      examinationCode: examination.code
    }];
  });
}

export type DashboardTab = 'courses' | 'history' | 'report';

interface Props {
  workspaceName?: string;
  recentWorkspaces: OrbitRecentWorkspace[];
  catalog: OrbitPracticalCatalog;
  attempts: OrbitPracticalAttempt[];
  report?: OrbitPracticalReport;
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
  onSaveCatalog: (catalog: OrbitPracticalCatalog) => void;
  onImportCatalog: () => void;
  onOpenWorkspace: () => void;
  onOpenRecentWorkspace: (path: string) => void;
  onStartPractical: (exercise: PracticalExercise) => void;
}

export const PracticalDashboard: React.FC<Props> = ({
  workspaceName,
  recentWorkspaces,
  catalog,
  attempts,
  report,
  activeTab,
  onChangeTab,
  onSaveCatalog,
  onImportCatalog,
  onOpenWorkspace,
  onOpenRecentWorkspace,
  onStartPractical
}) => {
  const [courseFilter, setCourseFilter] = useState('All courses');
  const [authoring, setAuthoring] = useState(false);
  const [editingInstitution, setEditingInstitution] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('');
  const [expandedAttemptId, setExpandedAttemptId] = useState<string | null>(null);

  const [institutionDraft, setInstitutionDraft] = useState({
    name: catalog.institution?.name ?? '',
    code: catalog.institution?.code ?? '',
    department: catalog.institution?.department ?? '',
    term: catalog.institution?.term ?? ''
  });

  const [draft, setDraft] = useState({
    courseId: catalog.courses[0]?.id ?? '__new__',
    newCourseCode: '',
    newCourseTitle: '',
    examinationId: catalog.examinations[0]?.id ?? '__new__',
    newExamCode: '',
    newExamTitle: '',
    topic: 'General',
    level: 'Beginner',
    durationMinutes: '30',
    marks: '10',
    title: '',
    description: '',
    constraints: '',
    gradingCriteria: '',
    sampleInput: '',
    sampleOutput: '',
    starter: 'def solve():\n    pass\n\nif __name__ == "__main__":\n    solve()\n',
    visibleTests: [{ name: 'Sample', input: '', expectedOutput: '', weight: 1 }] as OrbitPracticalTestCase[],
    hiddenTests: [] as OrbitPracticalTestCase[]
  });

  const allExercises = useMemo(() => exercisesFromCatalog(catalog), [catalog]);
  const filteredExercises = useMemo(
    () => allExercises.filter((item) => courseFilter === 'All courses' || item.course === courseFilter),
    [allExercises, courseFilter]
  );

  const questionStatusMap = useMemo(() => {
    const map = new Map<string, { status: 'not_started' | 'attempted' | 'passed'; bestPercentage: number | null; attemptsCount: number }>();
    for (const summary of report?.questionSummaries ?? []) {
      map.set(summary.questionId, {
        status: summary.status,
        bestPercentage: summary.bestPercentage,
        attemptsCount: summary.attemptsCount
      });
    }
    return map;
  }, [report]);

  const overview = report?.overview ?? {
    totalCourses: catalog.courses.length,
    totalExaminations: catalog.examinations.length,
    completedExaminations: 0,
    totalQuestions: allExercises.length,
    attemptedQuestions: 0,
    completedQuestions: 0,
    totalAttempts: attempts.length,
    averageScorePercent: null,
    bestScorePercent: null,
    totalTimeSeconds: 0,
    timeExpiredCount: 0
  };

  const filteredAttempts = useMemo(() => {
    const query = historyFilter.trim().toLowerCase();
    if (!query) return attempts;
    return attempts.filter((item) =>
      `${item.questionTitle} ${item.courseTitle} ${item.examinationTitle} ${item.topic} ${item.reason}`
        .toLowerCase()
        .includes(query)
    );
  }, [attempts, historyFilter]);

  const examsForSelectedCourse = catalog.examinations.filter(
    (exam) => draft.courseId !== '__new__' && exam.courseId === draft.courseId
  );

  const saveInstitution = () => {
    if (!institutionDraft.name.trim()) return;
    onSaveCatalog({
      ...catalog,
      institution: {
        id: catalog.institution?.id ?? 'institution',
        name: institutionDraft.name.trim(),
        code: institutionDraft.code.trim(),
        department: institutionDraft.department.trim(),
        term: institutionDraft.term.trim(),
        source: 'configured'
      }
    });
    setEditingInstitution(false);
  };

  const createQuestion = () => {
    if (!draft.title.trim()) return;

    let courseId = draft.courseId;
    let nextCourses = catalog.courses;
    if (courseId === '__new__' || !nextCourses.some((item) => item.id === courseId)) {
      if (!draft.newCourseTitle.trim()) return;
      courseId = crypto.randomUUID();
      nextCourses = [
        ...nextCourses,
        {
          id: courseId,
          code: draft.newCourseCode.trim() || undefined,
          title: draft.newCourseTitle.trim(),
          department: catalog.institution?.department || undefined,
          term: catalog.institution?.term || undefined
        }
      ];
    }

    let examinationId = draft.examinationId;
    let nextExams = catalog.examinations;
    if (
      examinationId === '__new__' ||
      !nextExams.some((item) => item.id === examinationId && item.courseId === courseId)
    ) {
      if (!draft.newExamTitle.trim()) return;
      examinationId = crypto.randomUUID();
      nextExams = [
        ...nextExams,
        {
          id: examinationId,
          courseId,
          code: draft.newExamCode.trim() || undefined,
          title: draft.newExamTitle.trim(),
          term: catalog.institution?.term || undefined,
          passPercentage: 60
        }
      ];
    }

    const visibleTests = draft.visibleTests
      .filter((test) => test.name.trim() || test.expectedOutput !== '')
      .map((test, idx) => ({
        id: `v-${idx + 1}`,
        name: test.name.trim() || `Test ${idx + 1}`,
        input: test.input,
        expectedOutput: test.expectedOutput,
        weight: Number(test.weight) > 0 ? Number(test.weight) : 1
      }));

    const hiddenTests = draft.hiddenTests
      .filter((test) => test.name.trim() || test.expectedOutput !== '')
      .map((test, idx) => ({
        id: `h-${idx + 1}`,
        name: test.name.trim() || `Hidden ${idx + 1}`,
        input: test.input,
        expectedOutput: test.expectedOutput,
        weight: Number(test.weight) > 0 ? Number(test.weight) : 1
      }));

    const newQuestionId = crypto.randomUUID();
    onSaveCatalog({
      ...catalog,
      courses: nextCourses,
      examinations: nextExams,
      questions: [
        ...catalog.questions,
        {
          id: newQuestionId,
          examinationId,
          topic: draft.topic.trim() || 'General',
          title: draft.title.trim(),
          level: draft.level,
          language: 'python',
          durationMinutes: Math.max(5, Number(draft.durationMinutes) || 30),
          marks: Math.max(1, Number(draft.marks) || 10),
          description: draft.description.trim() || 'Complete the programming task.',
          constraints: draft.constraints.split('\n').map((line) => line.trim()).filter(Boolean),
          sampleInput: draft.sampleInput,
          sampleOutput: draft.sampleOutput,
          visibleTests,
          hiddenTests,
          gradingCriteria: draft.gradingCriteria.split('\n').map((line) => line.trim()).filter(Boolean),
          starterFiles: [{ path: 'main.py', content: draft.starter }]
        }
      ]
    });

    setAuthoring(false);
    setDraft({
      ...draft,
      title: '',
      description: '',
      constraints: '',
      gradingCriteria: '',
      sampleInput: '',
      sampleOutput: '',
      visibleTests: [{ name: 'Sample', input: '', expectedOutput: '', weight: 1 }],
      hiddenTests: []
    });
  };

  const institution = catalog.institution;

  return (
    <section className="practical-dashboard">
      <header className="practical-dashboard-header">
        <div className="practical-header-title">
          <span className="practical-eyebrow">
            {institution?.code ? `${institution.code}` : 'ORBIT PRACTICALS'}
            {institution?.term ? ` · ${institution.term}` : ''}
          </span>
          <h1>{institution?.name || 'Institution practicals'}</h1>
          <p>
            {institution?.department ? `${institution.department} · ` : ''}
            {institution?.source === 'imported'
              ? 'Loaded from imported institution catalog.'
              : institution?.source === 'configured'
                ? 'Configured institution catalog stored locally on this device.'
                : 'Default course pack — import your institution JSON or configure course details.'}
          </p>
        </div>
        <div className="practical-header-actions">
          <button
            type="button"
            className="practical-workspace-button"
            onClick={() => {
              setInstitutionDraft({
                name: institution?.name ?? '',
                code: institution?.code ?? '',
                department: institution?.department ?? '',
                term: institution?.term ?? ''
              });
              setEditingInstitution((value) => !value);
              setAuthoring(false);
            }}
          >
            <Building2 size={14} /> Institution
          </button>
          <button type="button" className="practical-workspace-button" onClick={onImportCatalog}>
            <Upload size={14} /> Import catalog
          </button>
          <button
            type="button"
            className="practical-workspace-button"
            onClick={() => {
              setDraft((prev) => ({
                ...prev,
                courseId: catalog.courses[0]?.id ?? '__new__',
                examinationId: catalog.examinations[0]?.id ?? '__new__'
              }));
              setAuthoring((value) => !value);
              setEditingInstitution(false);
            }}
          >
            <Plus size={14} /> Author question
          </button>
          <button type="button" className="practical-workspace-button" onClick={onOpenWorkspace}>
            <FolderOpen size={14} /> {workspaceName || 'Open workspace'}
          </button>
        </div>
      </header>

      {editingInstitution && (
        <form
          className="practical-authoring"
          onSubmit={(event) => {
            event.preventDefault();
            saveInstitution();
          }}
        >
          <h2>Institution profile</h2>
          <input
            required
            placeholder="Institution name"
            value={institutionDraft.name}
            onChange={(e) => setInstitutionDraft({ ...institutionDraft, name: e.target.value })}
          />
          <input
            placeholder="Code (e.g. UNIV-CS)"
            value={institutionDraft.code}
            onChange={(e) => setInstitutionDraft({ ...institutionDraft, code: e.target.value })}
          />
          <input
            placeholder="Department"
            value={institutionDraft.department}
            onChange={(e) => setInstitutionDraft({ ...institutionDraft, department: e.target.value })}
          />
          <input
            placeholder="Academic term (e.g. 2026-Q4)"
            value={institutionDraft.term}
            onChange={(e) => setInstitutionDraft({ ...institutionDraft, term: e.target.value })}
          />
          <div className="practical-authoring-actions">
            <button type="button" className="practical-workspace-button" onClick={() => setEditingInstitution(false)}>Cancel</button>
            <button type="submit" className="practical-start-button">Save institution</button>
          </div>
        </form>
      )}

      {authoring && (
        <form
          className="practical-authoring practical-authoring-extended"
          onSubmit={(event) => {
            event.preventDefault();
            createQuestion();
          }}
        >
          <h2>Author examination question</h2>
          <label>
            Course
            <select
              value={draft.courseId}
              onChange={(e) => {
                const nextCourseId = e.target.value;
                const firstExam = catalog.examinations.find((item) => item.courseId === nextCourseId);
                setDraft({
                  ...draft,
                  courseId: nextCourseId,
                  examinationId: firstExam?.id ?? '__new__'
                });
              }}
            >
              {catalog.courses.map((item) => (
                <option key={item.id} value={item.id}>{item.code ? `${item.code} — ` : ''}{item.title}</option>
              ))}
              <option value="__new__">+ New course</option>
            </select>
          </label>
          {draft.courseId === '__new__' && (
            <>
              <input placeholder="Course code (e.g. CS201)" value={draft.newCourseCode} onChange={(e) => setDraft({ ...draft, newCourseCode: e.target.value })} />
              <input required placeholder="New course title" value={draft.newCourseTitle} onChange={(e) => setDraft({ ...draft, newCourseTitle: e.target.value })} />
            </>
          )}

          <label>
            Examination
            <select
              value={draft.examinationId}
              onChange={(e) => setDraft({ ...draft, examinationId: e.target.value })}
            >
              {examsForSelectedCourse.map((item) => (
                <option key={item.id} value={item.id}>{item.code ? `${item.code} — ` : ''}{item.title}</option>
              ))}
              <option value="__new__">+ New examination</option>
            </select>
          </label>
          {(draft.examinationId === '__new__' || draft.courseId === '__new__') && (
            <>
              <input placeholder="Exam code (e.g. LAB-02)" value={draft.newExamCode} onChange={(e) => setDraft({ ...draft, newExamCode: e.target.value })} />
              <input required placeholder="New examination title" value={draft.newExamTitle} onChange={(e) => setDraft({ ...draft, newExamTitle: e.target.value })} />
            </>
          )}

          <input required placeholder="Question title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <input placeholder="Topic (e.g. Strings)" value={draft.topic} onChange={(e) => setDraft({ ...draft, topic: e.target.value })} />
          <select value={draft.level} onChange={(e) => setDraft({ ...draft, level: e.target.value })}>
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>Advanced</option>
          </select>
          <input type="number" min={5} placeholder="Minutes" value={draft.durationMinutes} onChange={(e) => setDraft({ ...draft, durationMinutes: e.target.value })} />
          <input type="number" min={1} placeholder="Marks" value={draft.marks} onChange={(e) => setDraft({ ...draft, marks: e.target.value })} />
          <textarea className="practical-span-full" placeholder="Problem description" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          <textarea placeholder="Sample input" value={draft.sampleInput} onChange={(e) => setDraft({ ...draft, sampleInput: e.target.value })} />
          <textarea placeholder="Sample output" value={draft.sampleOutput} onChange={(e) => setDraft({ ...draft, sampleOutput: e.target.value })} />
          <textarea aria-label="Starter main.py" placeholder="Starter main.py" value={draft.starter} onChange={(e) => setDraft({ ...draft, starter: e.target.value })} />
          <textarea placeholder="Constraints (one per line)" value={draft.constraints} onChange={(e) => setDraft({ ...draft, constraints: e.target.value })} />
          <textarea placeholder="Grading criteria (one per line)" value={draft.gradingCriteria} onChange={(e) => setDraft({ ...draft, gradingCriteria: e.target.value })} />

          <div className="practical-span-full practical-test-editor">
            <div className="practical-section-heading">
              <h3>Visible test cases</h3>
              <button
                type="button"
                className="practical-workspace-button"
                onClick={() => setDraft({
                  ...draft,
                  visibleTests: [...draft.visibleTests, { name: `Case ${draft.visibleTests.length + 1}`, input: '', expectedOutput: '', weight: 1 }]
                })}
              >
                <Plus size={12} /> Add visible test
              </button>
            </div>
            {draft.visibleTests.map((test, idx) => (
              <div key={`vis-${idx}`} className="practical-test-editor-row">
                <input placeholder="Name" value={test.name} onChange={(e) => {
                  const next = [...draft.visibleTests];
                  next[idx] = { ...test, name: e.target.value };
                  setDraft({ ...draft, visibleTests: next });
                }} />
                <input placeholder="Stdin" value={test.input} onChange={(e) => {
                  const next = [...draft.visibleTests];
                  next[idx] = { ...test, input: e.target.value };
                  setDraft({ ...draft, visibleTests: next });
                }} />
                <input placeholder="Expected stdout" value={test.expectedOutput} onChange={(e) => {
                  const next = [...draft.visibleTests];
                  next[idx] = { ...test, expectedOutput: e.target.value };
                  setDraft({ ...draft, visibleTests: next });
                }} />
                <button type="button" className="icon-btn" aria-label="Remove visible test" onClick={() => setDraft({ ...draft, visibleTests: draft.visibleTests.filter((_, i) => i !== idx) })}>
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>

          <div className="practical-span-full practical-test-editor">
            <div className="practical-section-heading">
              <h3><Lock size={12} /> Hidden test cases (stored write-only in main process)</h3>
              <button
                type="button"
                className="practical-workspace-button"
                onClick={() => setDraft({
                  ...draft,
                  hiddenTests: [...draft.hiddenTests, { name: `Hidden ${draft.hiddenTests.length + 1}`, input: '', expectedOutput: '', weight: 1 }]
                })}
              >
                <Plus size={12} /> Add hidden test
              </button>
            </div>
            {draft.hiddenTests.map((test, idx) => (
              <div key={`hid-${idx}`} className="practical-test-editor-row">
                <input placeholder="Name" value={test.name} onChange={(e) => {
                  const next = [...draft.hiddenTests];
                  next[idx] = { ...test, name: e.target.value };
                  setDraft({ ...draft, hiddenTests: next });
                }} />
                <input placeholder="Stdin" value={test.input} onChange={(e) => {
                  const next = [...draft.hiddenTests];
                  next[idx] = { ...test, input: e.target.value };
                  setDraft({ ...draft, hiddenTests: next });
                }} />
                <input placeholder="Expected stdout" value={test.expectedOutput} onChange={(e) => {
                  const next = [...draft.hiddenTests];
                  next[idx] = { ...test, expectedOutput: e.target.value };
                  setDraft({ ...draft, hiddenTests: next });
                }} />
                <button type="button" className="icon-btn" aria-label="Remove hidden test" onClick={() => setDraft({ ...draft, hiddenTests: draft.hiddenTests.filter((_, i) => i !== idx) })}>
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>

          <div className="practical-authoring-actions practical-span-full">
            <button type="button" className="practical-workspace-button" onClick={() => setAuthoring(false)}>Cancel</button>
            <button type="submit" className="practical-start-button">Save question</button>
          </div>
        </form>
      )}

      <div className="practical-overview">
        <article>
          <BookOpen size={17} />
          <span>
            <b>{overview.completedQuestions}/{overview.totalQuestions}</b>
            <small>Questions passed</small>
          </span>
        </article>
        <article>
          <Target size={17} />
          <span>
            <b>{overview.completedExaminations}/{overview.totalExaminations}</b>
            <small>Exams completed</small>
          </span>
        </article>
        <article>
          <Award size={17} />
          <span>
            <b>{overview.averageScorePercent !== null ? `${overview.averageScorePercent}%` : '—'}</b>
            <small>Average score</small>
          </span>
        </article>
        <article>
          <Clock3 size={17} />
          <span>
            <b>{overview.totalAttempts}</b>
            <small>{overview.totalAttempts ? `Attempts · ${formatDuration(overview.totalTimeSeconds)}` : 'Attempts logged'}</small>
          </span>
        </article>
      </div>

      <nav className="practical-dashboard-tabs" role="tablist" aria-label="Practical dashboard sections">
        <button type="button" role="tab" aria-selected={activeTab === 'courses'} className={activeTab === 'courses' ? 'active' : ''} onClick={() => onChangeTab('courses')}>
          <Code2 size={14} /> Courses &amp; Exams
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'history'} className={activeTab === 'history' ? 'active' : ''} onClick={() => onChangeTab('history')}>
          <History size={14} /> Attempt History ({attempts.length})
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'report'} className={activeTab === 'report' ? 'active' : ''} onClick={() => onChangeTab('report')}>
          <BarChart3 size={14} /> Performance Report
        </button>
      </nav>

      {activeTab === 'courses' && (
        <>
          <div className="practical-list-heading">
            <div>
              <h2>Examination questions</h2>
              <span>{catalog.courses.length} course{catalog.courses.length === 1 ? '' : 's'} · {catalog.examinations.length} examination{catalog.examinations.length === 1 ? '' : 's'} · {allExercises.length} question{allExercises.length === 1 ? '' : 's'}</span>
            </div>
            <label>
              Course
              <select value={courseFilter} onChange={(event) => setCourseFilter(event.target.value)}>
                <option>All courses</option>
                {catalog.courses.map((item) => <option key={item.id}>{item.title}</option>)}
              </select>
            </label>
          </div>

          <div className="practical-exercise-list">
            {filteredExercises.map((exercise) => {
              const progress = questionStatusMap.get(exercise.id);
              const badge = progress?.status === 'passed'
                ? `Passed · ${progress.bestPercentage}%`
                : progress?.status === 'attempted'
                  ? `Attempted · ${progress.bestPercentage}%`
                  : 'Not started';
              return (
                <article className="practical-exercise-card" key={exercise.id}>
                  <div className={`practical-exercise-icon ${progress?.status === 'passed' ? 'passed' : ''}`}>
                    {progress?.status === 'passed' ? <CheckCircle2 size={17} /> : <Code2 size={17} />}
                  </div>
                  <div className="practical-exercise-content">
                    <div className="practical-exercise-meta">
                      <span>{exercise.courseCode ? `${exercise.courseCode} · ` : ''}{exercise.course}</span>
                      <span>{exercise.examinationCode ? `${exercise.examinationCode} · ` : ''}{exercise.examination}</span>
                    </div>
                    <h3>{exercise.title}</h3>
                    <p>{exercise.description}</p>
                    <div className="practical-exercise-details">
                      <span>{exercise.level}</span>
                      <span><Clock3 size={12} /> {exercise.durationMinutes} min</span>
                      <span>{exercise.marks} marks</span>
                      <span>{exercise.visibleTests.length} visible</span>
                      {(exercise.hiddenTestCount ?? 0) > 0 && <span><Lock size={11} /> {exercise.hiddenTestCount} hidden</span>}
                      <span className={`practical-progress-badge ${progress?.status ?? 'not_started'}`}>{badge}</span>
                    </div>
                  </div>
                  <button type="button" className="practical-start-button" onClick={() => onStartPractical(exercise)}>
                    <Play size={14} /> {progress?.attemptsCount ? 'Retry' : 'Start'} <ArrowRight size={13} />
                  </button>
                </article>
              );
            })}
            {!filteredExercises.length && (
              <p className="practical-empty-state">No examination questions match this filter.</p>
            )}
          </div>
        </>
      )}

      {activeTab === 'history' && (
        <section className="practical-history-section">
          <div className="practical-list-heading">
            <div>
              <h2>Attempt history</h2>
              <span>Every confirmed and time-expired submission is recorded atomically.</span>
            </div>
            <input
              type="search"
              className="practical-search-input"
              placeholder="Filter attempts…"
              value={historyFilter}
              onChange={(event) => setHistoryFilter(event.target.value)}
            />
          </div>

          {filteredAttempts.length ? (
            <div className="practical-history-list">
              {filteredAttempts.map((attempt) => {
                const expanded = expandedAttemptId === attempt.id;
                return (
                  <article key={attempt.id} className="practical-attempt-card">
                    <button
                      type="button"
                      className="practical-attempt-summary"
                      onClick={() => setExpandedAttemptId(expanded ? null : attempt.id)}
                      aria-expanded={expanded}
                    >
                      <div className="practical-attempt-main">
                        <b>{attempt.questionTitle}</b>
                        <span>{attempt.courseTitle || 'Course'} · {attempt.topic} · {new Date(attempt.submittedAt).toLocaleString()}</span>
                      </div>
                      <div className="practical-attempt-metrics">
                        <span className={`practical-reason-badge ${attempt.reason}`}>
                          {attempt.reason === 'time-expired' ? 'Time expired' : 'Confirmed'}
                        </span>
                        <span className={`practical-score-pill ${attempt.percentage >= 80 ? 'strong' : attempt.percentage >= 50 ? 'partial' : 'needs-work'}`}>
                          {attempt.score}/{attempt.maxScore} ({attempt.percentage}%)
                        </span>
                        <small>{formatDuration(attempt.durationSeconds)}</small>
                      </div>
                    </button>
                    {expanded && (
                      <div className="practical-attempt-detail">
                        <div className="practical-attempt-breakdown">
                          <span>Visible: {attempt.visiblePassed}/{attempt.visibleTotal}</span>
                          <span>Hidden: {attempt.hiddenPassed}/{attempt.hiddenTotal}</span>
                          <span>Status: {attempt.status}</span>
                        </div>
                        {attempt.feedback.length > 0 && (
                          <ul>
                            {attempt.feedback.map((line) => <li key={line}>{line}</li>)}
                          </ul>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="practical-empty-state">No submissions recorded yet. Complete and submit a practical question to see your attempt history.</p>
          )}
        </section>
      )}

      {activeTab === 'report' && (
        <section className="practical-report-section">
          <div className="practical-report-grid">
            <div className="practical-report-card">
              <h2>Course progress</h2>
              {(report?.courseProgress ?? []).length ? (
                <div className="practical-progress-list">
                  {(report?.courseProgress ?? []).map((course) => (
                    <div key={course.courseId} className="practical-progress-row">
                      <div className="practical-progress-label">
                        <b>{course.code ? `${course.code} — ` : ''}{course.title}</b>
                        <span>{course.completedQuestions}/{course.totalQuestions} passed · {course.averageScorePercent !== null ? `${course.averageScorePercent}%` : '—'}</span>
                      </div>
                      <div className="practical-progress-bar">
                        <div style={{ width: `${course.percentComplete}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : <p className="practical-empty-state">No courses configured.</p>}
            </div>

            <div className="practical-report-card">
              <h2>Topic performance</h2>
              {(report?.topicPerformance ?? []).length ? (
                <div className="practical-progress-list">
                  {(report?.topicPerformance ?? []).map((topic) => (
                    <div key={topic.topic} className="practical-progress-row">
                      <div className="practical-progress-label">
                        <b>{topic.topic}</b>
                        <span>
                          <em className={`practical-mastery-badge ${topic.mastery.toLowerCase().replaceAll(' ', '-')}`}>{topic.mastery}</em>
                          {' '}Best {topic.bestPercent}% · Avg {topic.averagePercent}% ({topic.attempts} attempt{topic.attempts === 1 ? '' : 's'})
                        </span>
                      </div>
                      <div className="practical-progress-bar">
                        <div style={{ width: `${topic.bestPercent}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : <p className="practical-empty-state">Submit attempts to generate topic-level mastery analytics.</p>}
            </div>
          </div>

          <div className="practical-report-card">
            <h2>Recommendations</h2>
            {(report?.recommendations ?? []).length ? (
              <ul className="practical-recommendations">
                {(report?.recommendations ?? []).map((item) => <li key={item}>{item}</li>)}
              </ul>
            ) : (
              <p className="practical-empty-state">Start a practical question to unlock personalized recommendations.</p>
            )}
          </div>
        </section>
      )}

      <section className="practical-recent">
        <div>
          <h2>Recent workspaces</h2>
          <span>Continue in an existing coding workspace.</span>
        </div>
        {recentWorkspaces.length ? recentWorkspaces.slice(0, 3).map((recent) => (
          <button type="button" key={recent.path} onClick={() => onOpenRecentWorkspace(recent.path)}>
            <FolderOpen size={14} />
            <span><b>{recent.name}</b><small>{recent.path}</small></span>
            <ArrowRight size={13} />
          </button>
        )) : <p>No recent workspaces yet.</p>}
      </section>
    </section>
  );
};
