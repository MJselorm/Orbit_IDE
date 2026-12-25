const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  buildPerformanceReport,
  generateFeedback,
  readAttempts,
  recordAttempt
} = require('./practical-attempts.cjs');

test('recordAttempt persists atomically across concurrent writes and strips hidden test data', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-attempts-'));
  try {
    await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        recordAttempt(userData, {
          questionId: `q-${index}`,
          questionTitle: `Question ${index}`,
          courseId: 'c1',
          courseTitle: 'CS101',
          examinationId: 'e1',
          examinationTitle: 'Lab 1',
          topic: 'Strings',
          score: 5 + index,
          maxScore: 10,
          durationSeconds: 120,
          reason: index % 2 === 0 ? 'confirmed' : 'time-expired',
          results: [
            {
              id: 'h-1',
              name: 'SecretHidden',
              visible: false,
              status: 'wrong_answer',
              passed: false,
              input: 'SECRET_INPUT',
              expectedOutput: 'SECRET_EXPECTED',
              actualOutput: 'SECRET_ACTUAL',
              error: 'SECRET_ERR'
            }
          ]
        })
      )
    );
    const attempts = await readAttempts(userData);
    assert.equal(attempts.length, 6);
    const serialized = JSON.stringify(attempts);
    assert.doesNotMatch(serialized, /SECRET_INPUT|SECRET_EXPECTED|SECRET_ACTUAL|SECRET_ERR|SecretHidden/u);
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('buildPerformanceReport computes real progress, topic mastery, and recommendations', () => {
  const catalog = {
    courses: [{ id: 'c1', code: 'CS101', title: 'Python' }],
    examinations: [{ id: 'e1', courseId: 'c1', code: 'LAB1', title: 'Lab 1', passPercentage: 60 }],
    questions: [
      { id: 'q1', examinationId: 'e1', topic: 'Strings', title: 'Word count', marks: 10 },
      { id: 'q2', examinationId: 'e1', topic: 'Loops', title: 'Sum loop', marks: 10 }
    ]
  };
  const attempts = [
    {
      id: 'a1',
      submittedAt: '2026-12-25T05:00:00.000Z',
      questionId: 'q1',
      questionTitle: 'Word count',
      examinationId: 'e1',
      courseId: 'c1',
      topic: 'Strings',
      score: 10,
      maxScore: 10,
      visiblePassed: 1,
      visibleTotal: 1,
      hiddenPassed: 2,
      hiddenTotal: 2,
      durationSeconds: 180,
      reason: 'confirmed',
      status: 'graded',
      results: [{ visible: true, status: 'passed', passed: true }]
    },
    {
      id: 'a2',
      submittedAt: '2026-12-25T05:10:00.000Z',
      questionId: 'q2',
      questionTitle: 'Sum loop',
      examinationId: 'e1',
      courseId: 'c1',
      topic: 'Loops',
      score: 4,
      maxScore: 10,
      visiblePassed: 1,
      visibleTotal: 1,
      hiddenPassed: 0,
      hiddenTotal: 2,
      durationSeconds: 600,
      reason: 'time-expired',
      status: 'partial',
      results: [
        { visible: true, status: 'passed', passed: true },
        { visible: false, status: 'timeout', passed: false }
      ]
    }
  ];

  const report = buildPerformanceReport(attempts, catalog);
  assert.equal(report.overview.totalQuestions, 2);
  assert.equal(report.overview.attemptedQuestions, 2);
  assert.equal(report.overview.completedQuestions, 1);
  assert.equal(report.overview.completedExaminations, 0);
  assert.equal(report.overview.averageScorePercent, 70);
  assert.equal(report.overview.timeExpiredCount, 1);
  assert.equal(report.overview.totalTimeSeconds, 780);
  assert.equal(report.courseProgress[0].percentComplete, 50);
  assert.equal(report.topicPerformance[0].topic, 'Loops');
  assert.equal(report.topicPerformance[0].mastery, 'Needs focus');
  assert.equal(report.topicPerformance[1].topic, 'Strings');
  assert.equal(report.topicPerformance[1].mastery, 'Strong');
  assert.ok(report.recommendations.some((item) => item.includes('Loops')));
});

test('generateFeedback produces targeted guidance for hidden failures and time expiry', () => {
  const feedback = generateFeedback({
    results: [{ status: 'wrong_answer' }],
    status: 'partial',
    visiblePassed: 2,
    visibleTotal: 2,
    hiddenPassed: 0,
    hiddenTotal: 2,
    reason: 'time-expired'
  });
  assert.ok(feedback.some((line) => line.includes('hidden edge-case')));
  assert.ok(feedback.some((line) => line.includes('Time expired')));
});
