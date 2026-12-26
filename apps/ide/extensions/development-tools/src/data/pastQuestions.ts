import type { PracticalExercise } from '../components/PracticalDashboard';

export interface PastQuestion {
  id: string;
  course: string;
  courseCode: string;
  year: string;
  session: string;
  topic: string;
  title: string;
  level: string;
  marks: number;
  description: string;
  exercise: PracticalExercise;
}

const createExercise = (question: Omit<PastQuestion, 'exercise'>, input: string, output: string): PracticalExercise => ({
  id: question.id,
  examinationId: `past-${question.year}-${question.courseCode.toLowerCase()}`,
  course: question.course,
  courseCode: question.courseCode,
  examination: `${question.year} ${question.session}`,
  examinationCode: 'PAST PAPER',
  topic: question.topic,
  title: question.title,
  level: question.level,
  language: 'python',
  durationMinutes: 30,
  marks: question.marks,
  description: question.description,
  constraints: ['Use standard input and output.', 'Write a clear, efficient solution.'],
  sampleInput: input,
  sampleOutput: output,
  visibleTests: [{ id: 'sample', name: 'Sample', input, expectedOutput: output, weight: 1 }],
  hiddenTestCount: 0,
  gradingCriteria: ['Produce the expected output for the supplied input.'],
  starterFiles: [{ path: 'main.py', content: '# Write your solution here.\n' }]
});

const questions = [
  {
    id: 'past-cs101-2024-vowels', course: 'Introduction to Python', courseCode: 'CS101', year: '2024', session: 'First semester',
    topic: 'Strings', title: 'Count vowels', level: 'Beginner', marks: 10,
    description: 'Read a line of text and print the number of vowels it contains.'
  },
  {
    id: 'past-cs102-2023-frequency', course: 'Programming Fundamentals', courseCode: 'CS102', year: '2023', session: 'Second semester',
    topic: 'Lists and iteration', title: 'Most frequent number', level: 'Intermediate', marks: 15,
    description: 'Read a list of integers and print the value that occurs most often.'
  },
  {
    id: 'past-cs101-2022-palindrome', course: 'Introduction to Python', courseCode: 'CS101', year: '2022', session: 'First semester',
    topic: 'Logic', title: 'Palindrome checker', level: 'Beginner', marks: 10,
    description: 'Determine whether a supplied word reads the same forwards and backwards.'
  }
] as const;

export const pastQuestions: PastQuestion[] = [
  { ...questions[0], exercise: createExercise(questions[0], 'Orbit', '2') },
  { ...questions[1], exercise: createExercise(questions[1], '6\n2 3 2 4 2 3', '2') },
  { ...questions[2], exercise: createExercise(questions[2], 'level', 'Palindrome') }
];
