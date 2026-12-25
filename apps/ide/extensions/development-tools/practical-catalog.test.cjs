const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  importCatalog,
  readCatalog,
  sanitizeCatalogForRenderer,
  writeCatalog
} = require('./practical-catalog.cjs');

test('practical catalog persists a course, examination, question, and starter bundle', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-practicals-'));
  const catalog = {
    courses: [{ id: 'course-1', title: 'Algorithms' }],
    examinations: [{ id: 'exam-1', courseId: 'course-1', title: 'Midterm' }],
    questions: [{ id: 'question-1', examinationId: 'exam-1', title: 'Sorting', starterFiles: [{ path: 'src/main.py', content: 'print(1)' }] }]
  };
  try {
    await writeCatalog(userData, catalog);
    assert.deepEqual(await readCatalog(userData), catalog);
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('catalog drops examinations and questions without valid parents', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-practicals-'));
  try {
    await writeCatalog(userData, { courses: [], examinations: [{ id: 'orphan', courseId: 'missing', title: 'Exam' }], questions: [{ id: 'orphan-question', examinationId: 'orphan', title: 'Question', starterFiles: [] }] });
    assert.deepEqual(await readCatalog(userData), { courses: [], examinations: [], questions: [] });
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('sanitizeCatalogForRenderer hides hiddenTests and exposes hiddenTestCount', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-practicals-'));
  try {
    const imported = await importCatalog(userData, {
      institution: { name: 'State University', code: 'SU-CS', department: 'CS', term: '2026-Fall' },
      courses: [{ id: 'c1', code: 'CS101', title: 'Python 101' }],
      examinations: [{ id: 'e1', courseId: 'c1', code: 'LAB1', title: 'Lab 1' }],
      questions: [{
        id: 'q1',
        examinationId: 'e1',
        topic: 'Math',
        title: 'Square',
        level: 'Beginner',
        durationMinutes: 15,
        marks: 10,
        description: 'Square an integer',
        visibleTests: [{ name: 'Sample', input: '3', expectedOutput: '9' }],
        hiddenTests: [{ name: 'Secret', input: '12', expectedOutput: '144', weight: 2 }],
        starterFiles: [{ path: 'main.py', content: '' }]
      }]
    });
    assert.equal(imported.institution.source, 'imported');
    const safe = sanitizeCatalogForRenderer(imported);
    assert.equal(safe.questions[0].hiddenTests, undefined);
    assert.equal(safe.questions[0].hiddenTestCount, 1);

    // Saving renderer catalog without hiddenTests must preserve existing hiddenTests.
    await writeCatalog(userData, {
      ...safe,
      institution: { ...safe.institution, name: 'State University Updated', source: 'configured' }
    }, { preserveHiddenTests: true });
    const reloaded = await readCatalog(userData);
    assert.equal(reloaded.institution.name, 'State University Updated');
    assert.equal(reloaded.questions[0].hiddenTests.length, 1);
    assert.equal(reloaded.questions[0].hiddenTests[0].expectedOutput, '144');
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('readCatalog loads institution catalog from configured path when local file does not exist', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-practicals-'));
  const configuredDir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-inst-'));
  const configuredPath = path.join(configuredDir, 'institution.json');
  try {
    await fs.writeFile(configuredPath, JSON.stringify({
      institution: { name: 'Polytechnic Institute', code: 'POLY' },
      courses: [{ id: 'cs200', title: 'Data Structures' }],
      examinations: [{ id: 'exam-a', courseId: 'cs200', title: 'Practical A' }],
      questions: [{ id: 'q-a', examinationId: 'exam-a', topic: 'Trees', title: 'Count nodes', starterFiles: [{ path: 'main.py', content: '' }] }]
    }), 'utf8');
    const catalog = await readCatalog(userData, { configuredPath });
    assert.equal(catalog.institution.name, 'Polytechnic Institute');
    assert.equal(catalog.institution.source, 'imported');
    assert.equal(catalog.courses[0].id, 'cs200');
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
    await fs.rm(configuredDir, { recursive: true, force: true });
  }
});
