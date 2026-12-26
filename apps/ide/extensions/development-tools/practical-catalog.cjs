const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const SCHEMA_VERSION = 2;
const writeQueues = new Map();

const defaultInstitution = {
  id: "local-institution",
  name: "Orbit Computer Science Department",
  code: "ORBIT-CS",
  department: "Computer Science",
  term: "2026-Q4",
  source: "bundled"
};

const seedCatalog = {
  schemaVersion: SCHEMA_VERSION,
  institution: { ...defaultInstitution },
  courses: [
    {
      id: "cs101-python",
      code: "CS101",
      title: "Introduction to Python",
      department: "Computer Science",
      instructor: "Faculty Team",
      term: "2026-Q4",
      credits: 3
    },
    {
      id: "cs102-fundamentals",
      code: "CS102",
      title: "Programming Fundamentals",
      department: "Computer Science",
      instructor: "Faculty Team",
      term: "2026-Q4",
      credits: 4
    }
  ],
  examinations: [
    {
      id: "cs101-lab-1",
      courseId: "cs101-python",
      code: "LAB-01",
      title: "Lab Practical 1: Input, Strings & Logic",
      term: "2026-Q4",
      durationMinutes: 45,
      totalMarks: 25,
      passPercentage: 60,
      instructions: "Read standard input carefully and print only the requested output."
    },
    {
      id: "cs102-lab-1",
      courseId: "cs102-fundamentals",
      code: "LAB-01",
      title: "Lab Practical 1: Collections & Iteration",
      term: "2026-Q4",
      durationMinutes: 30,
      totalMarks: 20,
      passPercentage: 60,
      requiresPassword: true,
      instructions: "Handle edge cases including negative values and single-element inputs."
    }
  ],
  questions: [
    {
      id: "integer-sum",
      examinationId: "cs101-lab-1",
      topic: "Input and output",
      title: "Add two integers",
      level: "Beginner",
      language: "python",
      durationMinutes: 20,
      marks: 10,
      description: "Read two integers from standard input and print their sum.",
      constraints: [
        "The input contains exactly two integers.",
        "Each integer is between -1,000,000 and 1,000,000."
      ],
      sampleInput: "12 30",
      sampleOutput: "42",
      visibleTests: [
        { id: "v-1", name: "Sample", input: "12 30", expectedOutput: "42", weight: 1 },
        { id: "v-2", name: "Negative values", input: "-8 3", expectedOutput: "-5", weight: 1 }
      ],
      hiddenTests: [
        { id: "h-1", name: "Zero boundary", input: "0 0", expectedOutput: "0", weight: 1 },
        { id: "h-2", name: "Large integers", input: "-1000000 999999", expectedOutput: "-1", weight: 2 }
      ],
      gradingCriteria: [
        "Read both input values correctly.",
        "Print only the sum followed by a newline."
      ],
      starterFiles: [
        {
          path: "main.py",
          content: "values = list(map(int, input().split()))\n\n# Print the sum of the two integers.\n"
        }
      ]
    },
    {
      id: "word-count",
      examinationId: "cs101-lab-1",
      topic: "Strings",
      title: "Count words in a sentence",
      level: "Beginner",
      language: "python",
      durationMinutes: 25,
      marks: 15,
      description: "Read one line of text and print the number of whitespace-separated words.",
      constraints: [
        "The line may contain leading or trailing whitespace.",
        "An empty line contains zero words."
      ],
      sampleInput: "Orbit helps students learn",
      sampleOutput: "4",
      visibleTests: [
        { id: "v-1", name: "Sample", input: "Orbit helps students learn", expectedOutput: "4", weight: 1 },
        { id: "v-2", name: "Extra spaces", input: "  spaced   words  ", expectedOutput: "2", weight: 1 }
      ],
      hiddenTests: [
        { id: "h-1", name: "Empty line", input: "\n", expectedOutput: "0", weight: 1 },
        { id: "h-2", name: "Whitespace only", input: "   \t  \n", expectedOutput: "0", weight: 2 }
      ],
      gradingCriteria: [
        "Handle empty and whitespace-only input.",
        "Count words separated by one or more spaces."
      ],
      starterFiles: [
        {
          path: "main.py",
          content: "sentence = input()\n\n# Count and print the words in the sentence.\n"
        }
      ]
    },
    {
      id: "largest-value",
      examinationId: "cs102-lab-1",
      topic: "Lists and iteration",
      title: "Find the largest value",
      level: "Intermediate",
      language: "python",
      durationMinutes: 30,
      marks: 20,
      description: "Read a count followed by that many integers. Print the largest integer.",
      constraints: [
        "The count is at least 1.",
        "Values may be negative."
      ],
      sampleInput: "5\n-4 9 2 17 3",
      sampleOutput: "17",
      visibleTests: [
        { id: "v-1", name: "Sample", input: "5\n-4 9 2 17 3", expectedOutput: "17", weight: 1 },
        { id: "v-2", name: "Single value", input: "1\n42", expectedOutput: "42", weight: 1 }
      ],
      hiddenTests: [
        { id: "h-1", name: "All negative", input: "4\n-10 -3 -7 -20", expectedOutput: "-3", weight: 2 },
        { id: "h-2", name: "Duplicate max", input: "5\n8 8 1 8 2", expectedOutput: "8", weight: 1 }
      ],
      gradingCriteria: [
        "Read the declared number of values.",
        "Return the maximum, including for all-negative input."
      ],
      starterFiles: [
        {
          path: "main.py",
          content: "count = int(input())\nvalues = list(map(int, input().split()))\n\n# Print the largest value.\n"
        }
      ]
    }
  ]
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function catalogPath(userData) {
  return path.join(userData, "practical-catalog.json");
}

function normalizeString(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function normalizeTestCase(item, index, prefix) {
  if (!item || typeof item !== "object") return null;
  const expectedOutput = typeof item.expectedOutput === "string" ? item.expectedOutput : "";
  const input = typeof item.input === "string" ? item.input : "";
  const weightRaw = Number(item.weight);
  const weight = Number.isFinite(weightRaw) && weightRaw > 0 ? weightRaw : 1;
  return {
    id: normalizeString(item.id) || `${prefix}-${index + 1}`,
    name: normalizeString(item.name) || `${prefix === "h" ? "Hidden" : "Test"} ${index + 1}`,
    input,
    expectedOutput,
    weight
  };
}

function normalizeInstitution(institution) {
  if (!institution || typeof institution !== "object" || Array.isArray(institution)) {
    return undefined;
  }
  const name = normalizeString(institution.name);
  if (!name) return undefined;
  const source = ["configured", "imported", "bundled"].includes(institution.source)
    ? institution.source
    : "configured";
  return {
    id: normalizeString(institution.id) || "institution",
    name,
    code: normalizeString(institution.code),
    department: normalizeString(institution.department),
    term: normalizeString(institution.term),
    source
  };
}

function normalizeCourse(item) {
  if (!item || typeof item.id !== "string" || !item.id.trim() || typeof item.title !== "string" || !item.title.trim()) {
    return null;
  }
  const normalized = { id: item.id.trim(), title: item.title.trim() };
  if (typeof item.code === "string" && item.code.trim()) normalized.code = item.code.trim();
  if (typeof item.department === "string" && item.department.trim()) normalized.department = item.department.trim();
  if (typeof item.instructor === "string" && item.instructor.trim()) normalized.instructor = item.instructor.trim();
  if (typeof item.term === "string" && item.term.trim()) normalized.term = item.term.trim();
  if (Number.isFinite(Number(item.credits)) && Number(item.credits) > 0) normalized.credits = Number(item.credits);
  return normalized;
}

function normalizeExamination(item, courseIds) {
  if (
    !item ||
    typeof item.id !== "string" ||
    !item.id.trim() ||
    typeof item.title !== "string" ||
    !item.title.trim() ||
    !courseIds.has(item.courseId)
  ) {
    return null;
  }
  const normalized = {
    id: item.id.trim(),
    courseId: item.courseId,
    title: item.title.trim()
  };
  if (typeof item.code === "string" && item.code.trim()) normalized.code = item.code.trim();
  if (typeof item.term === "string" && item.term.trim()) normalized.term = item.term.trim();
  if (typeof item.instructions === "string" && item.instructions.trim()) normalized.instructions = item.instructions.trim();
  if (typeof item.requiresPassword === "boolean") normalized.requiresPassword = item.requiresPassword;
  if (Number.isFinite(Number(item.durationMinutes)) && Number(item.durationMinutes) > 0) {
    normalized.durationMinutes = Number(item.durationMinutes);
  }
  if (Number.isFinite(Number(item.totalMarks)) && Number(item.totalMarks) >= 0) {
    normalized.totalMarks = Number(item.totalMarks);
  }
  if (Number.isFinite(Number(item.passPercentage)) && Number(item.passPercentage) >= 0 && Number(item.passPercentage) <= 100) {
    normalized.passPercentage = Number(item.passPercentage);
  }
  return normalized;
}

function normalizeQuestion(item, examinationIds) {
  if (
    !item ||
    typeof item.id !== "string" ||
    !item.id.trim() ||
    typeof item.title !== "string" ||
    !item.title.trim() ||
    !examinationIds.has(item.examinationId) ||
    !Array.isArray(item.starterFiles)
  ) {
    return null;
  }

  const starterFiles = item.starterFiles
    .filter((file) => file && typeof file.path === "string" && file.path.trim())
    .map((file) => ({
      path: file.path.trim(),
      content: typeof file.content === "string" ? file.content : ""
    }));

  const hasExtendedFields =
    item.topic !== undefined ||
    item.description !== undefined ||
    item.visibleTests !== undefined ||
    item.hiddenTests !== undefined ||
    item.marks !== undefined ||
    item.durationMinutes !== undefined;

  if (!hasExtendedFields) {
    return {
      id: item.id.trim(),
      examinationId: item.examinationId,
      title: item.title.trim(),
      starterFiles
    };
  }

  const visibleTests = Array.isArray(item.visibleTests)
    ? item.visibleTests.map((t, i) => normalizeTestCase(t, i, "v")).filter(Boolean)
    : [];
  const hiddenTests = Array.isArray(item.hiddenTests)
    ? item.hiddenTests.map((t, i) => normalizeTestCase(t, i, "h")).filter(Boolean)
    : [];

  return {
    id: item.id.trim(),
    examinationId: item.examinationId,
    topic: normalizeString(item.topic, "General") || "General",
    title: item.title.trim(),
    level: normalizeString(item.level, "Beginner") || "Beginner",
    language: normalizeString(item.language, "python") || "python",
    durationMinutes: Number.isFinite(Number(item.durationMinutes)) && Number(item.durationMinutes) > 0
      ? Number(item.durationMinutes)
      : 30,
    marks: Number.isFinite(Number(item.marks)) && Number(item.marks) >= 0
      ? Number(item.marks)
      : 10,
    description: normalizeString(item.description),
    constraints: Array.isArray(item.constraints)
      ? item.constraints.filter((c) => typeof c === "string" && c.trim()).map((c) => c.trim())
      : [],
    sampleInput: typeof item.sampleInput === "string" ? item.sampleInput : "",
    sampleOutput: typeof item.sampleOutput === "string" ? item.sampleOutput : "",
    visibleTests,
    hiddenTests,
    gradingCriteria: Array.isArray(item.gradingCriteria)
      ? item.gradingCriteria.filter((c) => typeof c === "string" && c.trim()).map((c) => c.trim())
      : [],
    starterFiles
  };
}

function normalize(catalog) {
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
    return clone(seedCatalog);
  }
  const courses = Array.isArray(catalog.courses)
    ? catalog.courses.map(normalizeCourse).filter(Boolean)
    : [];
  const courseIds = new Set(courses.map((item) => item.id));
  const examinations = Array.isArray(catalog.examinations)
    ? catalog.examinations.map((item) => normalizeExamination(item, courseIds)).filter(Boolean)
    : [];
  const examinationIds = new Set(examinations.map((item) => item.id));
  const questions = Array.isArray(catalog.questions)
    ? catalog.questions.map((item) => normalizeQuestion(item, examinationIds)).filter(Boolean)
    : [];

  const result = { courses, examinations, questions };
  const institution = normalizeInstitution(catalog.institution);
  if (institution) result.institution = institution;
  if (catalog.schemaVersion === SCHEMA_VERSION) result.schemaVersion = SCHEMA_VERSION;
  return result;
}

function sanitizeCatalogForRenderer(catalog) {
  const normalized = normalize(catalog);
  return {
    ...normalized,
    questions: normalized.questions.map((question) => {
      const { hiddenTests, ...rest } = question;
      return {
        ...rest,
        hiddenTestCount: Array.isArray(hiddenTests) ? hiddenTests.length : 0
      };
    })
  };
}

function mergeCatalogPreservingHiddenTests(existingCatalog, incomingCatalog) {
  const existingMap = new Map();
  for (const question of (existingCatalog?.questions ?? [])) {
    if (question && typeof question.id === "string" && Array.isArray(question.hiddenTests)) {
      existingMap.set(question.id, question.hiddenTests);
    }
  }

  const normalizedIncoming = normalize(incomingCatalog);
  const mergedQuestions = normalizedIncoming.questions.map((question) => {
    const hasExplicitHidden = Array.isArray(
      incomingCatalog?.questions?.find?.((item) => item && item.id === question.id)?.hiddenTests
    );
    if (hasExplicitHidden) {
      return question;
    }
    const preserved = existingMap.get(question.id);
    if (preserved && preserved.length > 0) {
      return { ...question, hiddenTests: clone(preserved) };
    }
    return question;
  });

  return {
    ...normalizedIncoming,
    schemaVersion: SCHEMA_VERSION,
    questions: mergedQuestions
  };
}

function validateImportCatalog(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Institution catalog must be a JSON object.");
  }
  if (!Array.isArray(raw.courses) || !Array.isArray(raw.examinations) || !Array.isArray(raw.questions)) {
    throw new Error("Institution catalog must include courses, examinations, and questions arrays.");
  }
  const normalized = normalize({
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    institution: {
      ...(raw.institution && typeof raw.institution === "object" ? raw.institution : {}),
      name: normalizeString(raw.institution?.name) || "Imported Institution",
      source: "imported"
    }
  });
  if (!normalized.courses.length) {
    throw new Error("Institution catalog must contain at least one valid course.");
  }
  if (!normalized.examinations.length) {
    throw new Error("Institution catalog must contain at least one valid examination linked to a course.");
  }
  if (!normalized.questions.length) {
    throw new Error("Institution catalog must contain at least one valid question linked to an examination.");
  }
  return normalized;
}

async function tryReadConfiguredCatalog(configuredPath) {
  if (!configuredPath || typeof configuredPath !== "string") return null;
  try {
    const raw = JSON.parse(await fs.readFile(configuredPath, "utf8"));
    return validateImportCatalog(raw);
  } catch {
    return null;
  }
}

async function writeFileAtomically(target, data) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600
    });
    await fs.rename(temporary, target);
  } catch (error) {
    try {
      await fs.unlink(temporary);
    } catch (cleanupError) {
      if (cleanupError.code !== "ENOENT") throw cleanupError;
    }
    throw error;
  }
}

function enqueueWrite(target, task) {
  const key = path.resolve(target);
  const previous = writeQueues.get(key) || Promise.resolve();
  const operation = previous.then(task);
  const queued = operation.catch(() => {});
  writeQueues.set(key, queued);
  void queued.finally(() => {
    if (writeQueues.get(key) === queued) writeQueues.delete(key);
  });
  return operation;
}

async function readCatalog(userData, options = {}) {
  const target = catalogPath(userData);
  try {
    return normalize(JSON.parse(await fs.readFile(target, "utf8")));
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) {
      const configuredPath = options.configuredPath ?? process.env.ORBIT_INSTITUTION_CATALOG_PATH;
      const fromEnv = await tryReadConfiguredCatalog(configuredPath);
      if (fromEnv) return fromEnv;
      return clone(seedCatalog);
    }
    throw error;
  }
}

async function writeCatalog(userData, catalog, options = {}) {
  const target = catalogPath(userData);
  return enqueueWrite(target, async () => {
    let next;
    if (options.preserveHiddenTests) {
      const existing = await readCatalog(userData, options);
      next = mergeCatalogPreservingHiddenTests(existing, catalog);
    } else {
      next = normalize(catalog);
    }
    await writeFileAtomically(target, next);
    return next;
  });
}

async function importCatalog(userData, rawCatalog) {
  const validated = validateImportCatalog(rawCatalog);
  const target = catalogPath(userData);
  return enqueueWrite(target, async () => {
    await writeFileAtomically(target, validated);
    return validated;
  });
}

module.exports = {
  SCHEMA_VERSION,
  defaultInstitution,
  importCatalog,
  mergeCatalogPreservingHiddenTests,
  normalize,
  readCatalog,
  sanitizeCatalogForRenderer,
  seedCatalog,
  validateImportCatalog,
  writeCatalog
};
