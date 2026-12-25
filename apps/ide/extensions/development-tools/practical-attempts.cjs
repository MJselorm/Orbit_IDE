const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const MAX_ATTEMPTS = 500;
const writeQueues = new Map();

const fileFor = (userData) => path.join(userData, 'practical-attempts.json');

function sanitizeTestSummary(results) {
  if (!Array.isArray(results)) return [];
  return results.map((item, idx) => {
    const visible = Boolean(item?.visible);
    const status = typeof item?.status === 'string'
      ? item.status
      : item?.passed
        ? 'passed'
        : item?.timedOut
          ? 'timeout'
          : 'wrong_answer';
    const base = {
      id: typeof item?.id === 'string' && item.id ? item.id : `t-${idx + 1}`,
      name: visible
        ? (typeof item?.name === 'string' && item.name ? item.name : `Test ${idx + 1}`)
        : `Hidden test ${idx + 1}`,
      visible,
      status,
      passed: Boolean(item?.passed),
      timedOut: Boolean(item?.timedOut),
      outputTruncated: Boolean(item?.outputTruncated),
      exitCode: item?.exitCode ?? null,
      durationMs: Number.isFinite(Number(item?.durationMs)) ? Number(item.durationMs) : 0,
      weight: Number.isFinite(Number(item?.weight)) && Number(item.weight) > 0 ? Number(item.weight) : 1,
      scoreAwarded: Number.isFinite(Number(item?.scoreAwarded)) ? Number(item.scoreAwarded) : 0,
      maxScore: Number.isFinite(Number(item?.maxScore)) ? Number(item.maxScore) : 0
    };
    return base;
  });
}

function generateFeedback({ results = [], status = 'graded', visiblePassed = 0, visibleTotal = 0, hiddenPassed = 0, hiddenTotal = 0, reason = 'confirmed', note = '' }) {
  const feedback = [];
  if (note) feedback.push(note);
  if (status === 'ungraded') {
    feedback.push('No runnable Python solution was evaluated for this submission.');
    return feedback;
  }

  const statuses = new Set(results.map((item) => item.status));
  if (statuses.has('syntax_error')) {
    feedback.push('Fix syntax or indentation errors before re-attempting.');
  }
  if (statuses.has('runtime_error')) {
    feedback.push('Check for runtime exceptions such as invalid input parsing or index errors.');
  }
  if (statuses.has('timeout')) {
    feedback.push('Your solution timed out on at least one test case. Check for infinite loops or inefficient algorithms.');
  }
  if (statuses.has('output_limit')) {
    feedback.push('Output exceeded the size limit. Remove debug prints or unbounded loops.');
  }
  if (visibleTotal > 0 && visiblePassed < visibleTotal) {
    feedback.push('Some visible test cases failed. Compare your output formatting and boundary handling with the sample I/O.');
  }
  if (hiddenTotal > 0 && hiddenPassed < hiddenTotal && visiblePassed === visibleTotal) {
    feedback.push('All visible tests passed, but one or more hidden edge-case tests failed. Test empty, negative, duplicate, and boundary inputs.');
  }
  if (reason === 'time-expired') {
    feedback.push('Time expired before manual submission; your latest saved workspace file was recorded automatically.');
  }
  if (!feedback.length && visiblePassed === visibleTotal && hiddenPassed === hiddenTotal) {
    feedback.push('All visible and hidden test cases passed.');
  }
  return feedback;
}

function normalizeAttempt(entry) {
  if (!entry || typeof entry !== 'object' || typeof entry.questionId !== 'string') return null;
  const maxScore = Number.isFinite(Number(entry.maxScore)) && Number(entry.maxScore) >= 0 ? Number(entry.maxScore) : 0;
  const score = Number.isFinite(Number(entry.score)) && Number(entry.score) >= 0 ? Math.min(maxScore || Number(entry.score), Number(entry.score)) : 0;
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  const results = sanitizeTestSummary(entry.results);
  const visibleResults = results.filter((item) => item.visible);
  const hiddenResults = results.filter((item) => !item.visible);
  const visiblePassed = Number.isFinite(Number(entry.visiblePassed)) ? Number(entry.visiblePassed) : visibleResults.filter((item) => item.passed).length;
  const visibleTotal = Number.isFinite(Number(entry.visibleTotal)) ? Number(entry.visibleTotal) : visibleResults.length;
  const hiddenPassed = Number.isFinite(Number(entry.hiddenPassed)) ? Number(entry.hiddenPassed) : hiddenResults.filter((item) => item.passed).length;
  const hiddenTotal = Number.isFinite(Number(entry.hiddenTotal)) ? Number(entry.hiddenTotal) : hiddenResults.length;
  const passed = Number.isFinite(Number(entry.passed)) ? Number(entry.passed) : visiblePassed + hiddenPassed;
  const total = Number.isFinite(Number(entry.total)) ? Number(entry.total) : visibleTotal + hiddenTotal;
  const status = ['graded', 'partial', 'ungraded'].includes(entry.status)
    ? entry.status
    : total === 0
      ? 'ungraded'
      : passed === total
        ? 'graded'
        : 'partial';
  const reason = entry.reason === 'time-expired' ? 'time-expired' : 'confirmed';
  const durationSeconds = Number.isFinite(Number(entry.durationSeconds)) && Number(entry.durationSeconds) >= 0
    ? Math.round(Number(entry.durationSeconds))
    : 0;

  return {
    id: typeof entry.id === 'string' && entry.id ? entry.id : randomUUID(),
    submittedAt: typeof entry.submittedAt === 'string' && entry.submittedAt ? entry.submittedAt : new Date().toISOString(),
    startedAt: typeof entry.startedAt === 'string' && entry.startedAt ? entry.startedAt : undefined,
    durationSeconds,
    questionId: entry.questionId,
    questionTitle: typeof entry.questionTitle === 'string' ? entry.questionTitle : entry.questionId,
    examinationId: typeof entry.examinationId === 'string' ? entry.examinationId : '',
    examinationTitle: typeof entry.examinationTitle === 'string' ? entry.examinationTitle : '',
    courseId: typeof entry.courseId === 'string' ? entry.courseId : '',
    courseTitle: typeof entry.courseTitle === 'string' ? entry.courseTitle : '',
    topic: typeof entry.topic === 'string' && entry.topic ? entry.topic : 'General',
    level: typeof entry.level === 'string' && entry.level ? entry.level : 'Beginner',
    score,
    maxScore,
    percentage,
    passed,
    total,
    visiblePassed,
    visibleTotal,
    hiddenPassed,
    hiddenTotal,
    reason,
    status,
    results,
    feedback: Array.isArray(entry.feedback) && entry.feedback.length
      ? entry.feedback.filter((item) => typeof item === 'string')
      : generateFeedback({ results, status, visiblePassed, visibleTotal, hiddenPassed, hiddenTotal, reason })
  };
}

async function readAttempts(userData) {
  try {
    const data = JSON.parse(await fs.readFile(fileFor(userData), 'utf8'));
    if (!Array.isArray(data)) return [];
    return data.map(normalizeAttempt).filter(Boolean);
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return [];
    throw error;
  }
}

async function writeAttemptsAtomically(target, entries) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, `${JSON.stringify(entries, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600
    });
    await fs.rename(temporary, target);
  } catch (error) {
    try {
      await fs.unlink(temporary);
    } catch (cleanupError) {
      if (cleanupError.code !== 'ENOENT') throw cleanupError;
    }
    throw error;
  }
}

async function recordAttempt(userData, attempt) {
  const target = fileFor(userData);
  const key = path.resolve(target);
  const previous = writeQueues.get(key) || Promise.resolve();
  const operation = previous.then(async () => {
    const entries = await readAttempts(userData);
    const record = normalizeAttempt({
      id: randomUUID(),
      submittedAt: new Date().toISOString(),
      ...attempt
    });
    if (!record) throw new Error('Invalid attempt record.');
    entries.unshift(record);
    await writeAttemptsAtomically(target, entries.slice(0, MAX_ATTEMPTS));
    return record;
  });
  const queued = operation.catch(() => {});
  writeQueues.set(key, queued);
  void queued.finally(() => {
    if (writeQueues.get(key) === queued) writeQueues.delete(key);
  });
  return operation;
}

function classifyMastery(percent) {
  if (percent >= 80) return 'Strong';
  if (percent >= 50) return 'Developing';
  return 'Needs focus';
}

function buildPerformanceReport(attempts, catalog) {
  const safeAttempts = Array.isArray(attempts) ? attempts.map(normalizeAttempt).filter(Boolean) : [];
  const courses = Array.isArray(catalog?.courses) ? catalog.courses : [];
  const examinations = Array.isArray(catalog?.examinations) ? catalog.examinations : [];
  const questions = Array.isArray(catalog?.questions) ? catalog.questions : [];

  const examById = new Map(examinations.map((item) => [item.id, item]));
  const courseById = new Map(courses.map((item) => [item.id, item]));
  const questionById = new Map(questions.map((item) => [item.id, item]));

  const bestByQuestion = new Map();
  const latestByQuestion = new Map();
  const attemptCountByQuestion = new Map();

  for (const attempt of safeAttempts) {
    attemptCountByQuestion.set(attempt.questionId, (attemptCountByQuestion.get(attempt.questionId) ?? 0) + 1);
    const prevLatest = latestByQuestion.get(attempt.questionId);
    if (!prevLatest || attempt.submittedAt > prevLatest.submittedAt) {
      latestByQuestion.set(attempt.questionId, attempt);
    }
    const prevBest = bestByQuestion.get(attempt.questionId);
    if (!prevBest || attempt.percentage > prevBest.percentage || (attempt.percentage === prevBest.percentage && attempt.submittedAt > prevBest.submittedAt)) {
      bestByQuestion.set(attempt.questionId, attempt);
    }
  }

  const questionSummaries = questions.map((question) => {
    const exam = examById.get(question.examinationId);
    const passThreshold = Number.isFinite(Number(exam?.passPercentage)) ? Number(exam.passPercentage) : 60;
    const best = bestByQuestion.get(question.id);
    const latest = latestByQuestion.get(question.id);
    const attemptsCount = attemptCountByQuestion.get(question.id) ?? 0;
    const completed = Boolean(best && best.status !== 'ungraded' && best.percentage >= passThreshold);
    return {
      questionId: question.id,
      title: question.title,
      examinationId: question.examinationId,
      courseId: exam?.courseId ?? '',
      topic: question.topic || 'General',
      marks: Number(question.marks ?? 0),
      attemptsCount,
      completed,
      status: !best ? 'not_started' : completed ? 'passed' : 'attempted',
      bestScore: best?.score ?? null,
      bestMaxScore: best?.maxScore ?? Number(question.marks ?? 0),
      bestPercentage: best?.percentage ?? null,
      latestSubmittedAt: latest?.submittedAt ?? null
    };
  });

  const examinationProgress = examinations.map((exam) => {
    const examQuestions = questionSummaries.filter((q) => q.examinationId === exam.id);
    const totalQuestions = examQuestions.length;
    const completedQuestions = examQuestions.filter((q) => q.completed).length;
    const attemptedQuestions = examQuestions.filter((q) => q.attemptsCount > 0).length;
    const totalMarks = examQuestions.reduce((sum, q) => sum + q.bestMaxScore, 0);
    const earnedMarks = examQuestions.reduce((sum, q) => sum + (q.bestScore ?? 0), 0);
    const percentComplete = totalQuestions > 0 ? Math.round((completedQuestions / totalQuestions) * 100) : 0;
    const averageScorePercent = totalMarks > 0 && attemptedQuestions > 0 ? Math.round((earnedMarks / totalMarks) * 100) : null;
    const completed = totalQuestions > 0 && completedQuestions === totalQuestions;
    return {
      examinationId: exam.id,
      courseId: exam.courseId,
      code: exam.code ?? '',
      title: exam.title,
      totalQuestions,
      attemptedQuestions,
      completedQuestions,
      earnedMarks,
      totalMarks,
      percentComplete,
      averageScorePercent,
      completed
    };
  });

  const courseProgress = courses.map((course) => {
    const courseExams = examinationProgress.filter((exam) => exam.courseId === course.id);
    const courseQuestions = questionSummaries.filter((q) => q.courseId === course.id);
    const totalQuestions = courseQuestions.length;
    const completedQuestions = courseQuestions.filter((q) => q.completed).length;
    const attemptedQuestions = courseQuestions.filter((q) => q.attemptsCount > 0).length;
    const completedExaminations = courseExams.filter((exam) => exam.completed).length;
    const totalMarks = courseQuestions.reduce((sum, q) => sum + q.bestMaxScore, 0);
    const earnedMarks = courseQuestions.reduce((sum, q) => sum + (q.bestScore ?? 0), 0);
    const percentComplete = totalQuestions > 0 ? Math.round((completedQuestions / totalQuestions) * 100) : 0;
    const averageScorePercent = totalMarks > 0 && attemptedQuestions > 0 ? Math.round((earnedMarks / totalMarks) * 100) : null;
    return {
      courseId: course.id,
      code: course.code ?? '',
      title: course.title,
      totalExaminations: courseExams.length,
      completedExaminations,
      totalQuestions,
      attemptedQuestions,
      completedQuestions,
      earnedMarks,
      totalMarks,
      percentComplete,
      averageScorePercent
    };
  });

  const topicMap = new Map();
  for (const attempt of safeAttempts) {
    const question = questionById.get(attempt.questionId);
    const topic = question?.topic || attempt.topic || 'General';
    if (!topicMap.has(topic)) {
      topicMap.set(topic, {
        topic,
        attempts: 0,
        scoreSum: 0,
        bestPercent: 0,
        timeSeconds: 0,
        failedHiddenCount: 0,
        timeoutCount: 0,
        syntaxErrorCount: 0
      });
    }
    const bucket = topicMap.get(topic);
    bucket.attempts += 1;
    bucket.scoreSum += attempt.percentage;
    bucket.bestPercent = Math.max(bucket.bestPercent, attempt.percentage);
    bucket.timeSeconds += attempt.durationSeconds;
    if (attempt.hiddenTotal > attempt.hiddenPassed) bucket.failedHiddenCount += 1;
    if (attempt.results.some((r) => r.status === 'timeout')) bucket.timeoutCount += 1;
    if (attempt.results.some((r) => r.status === 'syntax_error')) bucket.syntaxErrorCount += 1;
  }

  const topicPerformance = Array.from(topicMap.values())
    .map((bucket) => {
      const averagePercent = bucket.attempts > 0 ? Math.round(bucket.scoreSum / bucket.attempts) : 0;
      const mastery = classifyMastery(bucket.bestPercent);
      return {
        topic: bucket.topic,
        attempts: bucket.attempts,
        averagePercent,
        bestPercent: bucket.bestPercent,
        timeSeconds: bucket.timeSeconds,
        mastery,
        failedHiddenCount: bucket.failedHiddenCount,
        timeoutCount: bucket.timeoutCount,
        syntaxErrorCount: bucket.syntaxErrorCount
      };
    })
    .sort((a, b) => a.bestPercent - b.bestPercent || b.attempts - a.attempts);

  const recommendations = [];
  for (const topic of topicPerformance) {
    if (topic.syntaxErrorCount > 0) {
      recommendations.push(`Review Python syntax basics for "${topic.topic}" (${topic.syntaxErrorCount} attempt(s) had syntax errors).`);
    }
    if (topic.timeoutCount > 0) {
      recommendations.push(`Practice loop bounds and efficiency in "${topic.topic}" (${topic.timeoutCount} timeout(s)).`);
    }
    if (topic.failedHiddenCount > 0) {
      recommendations.push(`Test boundary and edge cases in "${topic.topic}" (${topic.failedHiddenCount} attempt(s) missed hidden tests).`);
    }
    if (topic.mastery === 'Needs focus') {
      recommendations.push(`Prioritize revisiting "${topic.topic}" (best score ${topic.bestPercent}%).`);
    }
  }
  const notStartedCount = questionSummaries.filter((q) => q.status === 'not_started').length;
  if (notStartedCount > 0) {
    recommendations.push(`Complete the remaining ${notStartedCount} unattempted question${notStartedCount === 1 ? '' : 's'} to finish your course track.`);
  }
  if (!recommendations.length && safeAttempts.length > 0) {
    recommendations.push('Strong progress across all attempted topics. Try authoring additional challenge cases or revisiting timed runs.');
  }

  const gradedAttempts = safeAttempts.filter((a) => a.status !== 'ungraded');
  const averageScorePercent = gradedAttempts.length > 0
    ? Math.round(gradedAttempts.reduce((sum, a) => sum + a.percentage, 0) / gradedAttempts.length)
    : null;
  const bestScorePercent = gradedAttempts.length > 0
    ? Math.max(...gradedAttempts.map((a) => a.percentage))
    : null;
  const totalTimeSeconds = safeAttempts.reduce((sum, a) => sum + a.durationSeconds, 0);
  const timeExpiredCount = safeAttempts.filter((a) => a.reason === 'time-expired').length;

  return {
    overview: {
      totalCourses: courses.length,
      totalExaminations: examinations.length,
      completedExaminations: examinationProgress.filter((e) => e.completed).length,
      totalQuestions: questions.length,
      attemptedQuestions: questionSummaries.filter((q) => q.attemptsCount > 0).length,
      completedQuestions: questionSummaries.filter((q) => q.completed).length,
      totalAttempts: safeAttempts.length,
      averageScorePercent,
      bestScorePercent,
      totalTimeSeconds,
      timeExpiredCount
    },
    questionSummaries,
    examinationProgress,
    courseProgress,
    topicPerformance,
    recommendations,
    recentAttempts: safeAttempts.slice(0, 50)
  };
}

module.exports = {
  buildPerformanceReport,
  generateFeedback,
  normalizeAttempt,
  readAttempts,
  recordAttempt,
  sanitizeTestSummary
};
