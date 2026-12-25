const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createWorkspaceFiles } = require('./workspace-files.cjs');

test('workspace service reads, writes, creates, renames, and deletes entries', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-workspace-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const service = createWorkspaceFiles();
  await service.setRoot(root);

  await service.createFolder('src');
  await service.createFile('src/main.ts');
  await service.createFile('src/existing.ts');
  assert.equal(await service.readFile('src/main.ts'), '');
  await service.writeFile('src/main.ts', 'export const ready = true;');
  assert.equal(await service.readFile('src/main.ts'), 'export const ready = true;');
  assert.deepEqual(await service.listTree(), [
    {
      type: 'folder',
      id: 'src',
      name: 'src',
      children: [
        { type: 'file', path: 'src/existing.ts' },
        { type: 'file', path: 'src/main.ts' }
      ]
    }
  ]);

  await service.renameEntry('src/main.ts', 'src/index.ts');
  assert.equal(await service.readFile('src/index.ts'), 'export const ready = true;');
  await assert.rejects(
    service.renameEntry('src/index.ts', 'src/existing.ts'),
    /already exists/
  );
  await service.deleteEntry('src');
  assert.deepEqual(await service.listTree(), []);
});

test('workspace service can restore a deleted entry from its undo backup', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-workspace-undo-'));
  const backups = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-workspace-undo-backups-'));
  t.after(async () => {
    await fs.rm(root, { recursive: true, force: true });
    await fs.rm(backups, { recursive: true, force: true });
  });
  const service = createWorkspaceFiles();
  await service.setRoot(root);
  await service.createFolder('src');
  await service.writeFile('src/main.ts', 'export const value = 42;');

  const deleted = await service.deleteEntry('src', backups);

  assert.deepEqual(await service.listTree(), []);
  await service.undoDelete(deleted.token);
  assert.equal(await service.readFile('src/main.ts'), 'export const value = 42;');
  await assert.rejects(service.undoDelete(deleted.token), /no longer available/);
});

test('workspace service extracts text from PDFs and reports unreadable PDFs', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-pdf-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const service = createWorkspaceFiles();
  await service.setRoot(root);

  await fs.copyFile(
    path.join(__dirname, 'node_modules', 'pdf-parse', 'test', 'data', '01-valid.pdf'),
    path.join(root, 'valid.pdf')
  );
  const text = await service.readFile('valid.pdf');
  assert.equal(typeof text, 'string');
  assert.ok(text.length > 0);

  await fs.writeFile(path.join(root, 'invalid.pdf'), 'not a pdf');
  await assert.rejects(service.readFile('invalid.pdf'), /This PDF could not be read/);
});

test('workspace service blocks paths outside the workspace and symbolic links', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-workspace-'));
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-outside-'));
  t.after(async () => {
    await fs.rm(root, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  });
  await fs.writeFile(path.join(outside, 'secret.txt'), 'private');
  const service = createWorkspaceFiles();
  await service.setRoot(root);

  await assert.rejects(service.readFile('../outside/secret.txt'), /stay inside/);
  await assert.rejects(service.createFile(path.join(outside, 'new.txt')), /stay inside/);

  try {
    await fs.symlink(outside, path.join(root, 'linked'), 'junction');
  } catch (error) {
    if (process.platform !== 'win32' || !['EPERM', 'EACCES'].includes(error.code)) {
      throw error;
    }
    return;
  }
  await assert.rejects(service.readFile('linked/secret.txt'), /Symbolic links/);
});

test('workspace search matches filenames and UTF-8 file contents within an optional folder', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-workspace-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const service = createWorkspaceFiles();
  await service.setRoot(root);
  await service.createFolder('src');
  await service.createFolder('docs');
  await service.writeFile('src/needle.ts', 'export const answer = 42;\n');
  await service.writeFile('docs/readme.md', 'The Answer is documented here.\n');

  assert.deepEqual(await service.search('answer'), [
    { path: 'docs/readme.md', kind: 'content', line: 1, preview: 'The Answer is documented here.' },
    { path: 'src/needle.ts', kind: 'content', line: 1, preview: 'export const answer = 42;' }
  ]);
  assert.deepEqual(await service.search('needle'), [
    { path: 'src/needle.ts', kind: 'filename' }
  ]);
  assert.deepEqual(await service.search('answer', 'src'), [
    { path: 'src/needle.ts', kind: 'content', line: 1, preview: 'export const answer = 42;' }
  ]);
});

test('project context includes structure, dependencies, docs and relevant code without environment files', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-workspace-context-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const service = createWorkspaceFiles();
  await service.setRoot(root);
  await service.createFolder('src');
  await service.createFolder('docs');
  await service.writeFile('package.json', JSON.stringify({
    name: 'context-fixture',
    dependencies: { react: '^19.0.0' }
  }));
  await service.writeFile('README.md', '# Context fixture\nThe README explains the project.');
  await service.writeFile('docs/architecture.md', '# Architecture\nThe app has a UI and service layer.');
  await service.writeFile('src/model-selection.ts', 'export function chooseProjectModel() { return "Muse"; }\n');
  await service.writeFile('.env', 'chooseProjectModel=do-not-include-this-secret');

  const context = await service.getProjectContext('Explain how to choose the project model');

  assert.match(context.name, /^orbit-workspace-context-.+ project context$/);
  assert.match(context.content, /## Project structure/);
  assert.match(context.content, /src\/model-selection\.ts/);
  assert.match(context.content, /## Dependencies and project manifests/);
  assert.match(context.content, /"react":"\^19\.0\.0"/);
  assert.match(context.content, /## Project documentation/);
  assert.match(context.content, /The app has a UI and service layer/);
  assert.match(context.content, /## Relevant code matches/);
  assert.match(context.content, /chooseProjectModel/);
  assert.doesNotMatch(context.content, /\.env|do-not-include-this-secret/);
  assert.ok(context.content.length <= 19000);
});

test('language source collection is workspace-scoped and excludes generated folders', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-workspace-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const service = createWorkspaceFiles();
  await service.setRoot(root);
  await service.createFolder('src');
  await service.createFolder('node_modules');
  await service.writeFile('src/index.ts', "import { greeting } from './greeting';\nconsole.log(greeting);\n");
  await service.writeFile('src/greeting.js', "export const greeting = 'hello';\n");
  await fs.writeFile(path.join(root, 'node_modules', 'ignored.js'), 'throw new Error();');
  await service.writeFile('notes.txt', 'not language-service input');

  assert.deepEqual(await service.readLanguageFiles(), [
    { path: 'src/greeting.js', content: "export const greeting = 'hello';\n" },
    { path: 'src/index.ts', content: "import { greeting } from './greeting';\nconsole.log(greeting);\n" }
  ]);
});

test('applies proposed creates and modifications only when originals are current', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-workspace-apply-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const service = createWorkspaceFiles();
  await service.setRoot(root);
  await service.writeFile('src.ts', 'const value = 1;\n');

  const result = await service.applyChanges([
    { path: 'src.ts', operation: 'modify', originalContent: 'const value = 1;\n', content: 'const value = 2;\n' },
    { path: 'new.ts', operation: 'create', originalContent: null, content: 'export {};\n' }
  ]);

  assert.deepEqual(result, [
    { path: 'src.ts', operation: 'modify' },
    { path: 'new.ts', operation: 'create' }
  ]);
  assert.equal(await service.readFile('src.ts'), 'const value = 2;\n');
  assert.equal(await service.readFile('new.ts'), 'export {};\n');
});

test('rejects stale, existing-create, and protected paths without applying any change', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-workspace-apply-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const service = createWorkspaceFiles();
  await service.setRoot(root);
  await service.writeFile('src.ts', 'newer content');

  await assert.rejects(
    service.applyChanges([
      { path: 'src.ts', operation: 'modify', originalContent: 'stale content', content: 'overwrite' },
      { path: 'another.ts', operation: 'create', originalContent: null, content: 'not applied' }
    ]),
    /changed after the proposal/
  );
  await assert.rejects(
    service.applyChanges([{ path: 'src.ts', operation: 'create', originalContent: null, content: 'overwrite' }]),
    /already exists/
  );
  await assert.rejects(
    service.applyChanges([{ path: '.env.local', operation: 'create', originalContent: null, content: 'secret' }]),
    /not allowed/
  );
  await assert.rejects(
    service.applyChanges([{ path: 'Node_Modules/new.js', operation: 'create', originalContent: null, content: '' }]),
    /not allowed/
  );
  assert.equal(await service.readFile('src.ts'), 'newer content');
  await assert.rejects(service.readFile('another.ts'), /does not exist/);
});
