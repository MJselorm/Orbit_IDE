const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const pdfParse = require('pdf-parse');

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TREE_ENTRIES = 20000;
const MAX_TREE_DEPTH = 20;
const MAX_SEARCH_RESULTS = 500;
const MAX_PROJECT_CONTEXT_CHARS = 19000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_MIME_TYPES = new Map([
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.webp', 'image/webp']
]);
const EXCLUDED_DIRECTORIES = new Set(['.git', 'node_modules', '.venv']);
const CONTEXT_MANIFEST_NAMES = new Set([
  'package.json',
  'pyproject.toml',
  'requirements.txt',
  'cargo.toml',
  'go.mod',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'composer.json',
  'gemfile'
]);
const CONTEXT_CODE_EXTENSIONS = new Set([
  '.c', '.cc', '.cpp', '.cs', '.go', '.h', '.hpp', '.java', '.js', '.jsx',
  '.mjs', '.cjs', '.php', '.py', '.rb', '.rs', '.sql', '.ts', '.tsx'
]);
const CONTEXT_STOP_WORDS = new Set([
  'about', 'after', 'also', 'from', 'have', 'into', 'make', 'more', 'that',
  'their', 'them', 'then', 'there', 'this', 'what', 'when', 'where', 'which',
  'with', 'would', 'your'
]);

function isExcludedFromProjectContext(relativePath) {
  const segments = relativePath.replaceAll('\\', '/').split('/');
  return segments.some((segment) => {
    const name = segment.toLowerCase();
    return name.startsWith('.env') ||
      ['secrets', 'credentials'].includes(name) ||
      /\.(pem|key|p12|pfx)$/i.test(name);
  });
}

function createWorkspaceFiles() {
  let workspaceRoot = null;
  const deletedEntries = new Map();

  async function setRoot(rootPath) {
    const resolved = await fs.realpath(rootPath);
    const stats = await fs.stat(resolved);
    if (!stats.isDirectory()) {
      throw new Error('The selected workspace is not a directory.');
    }
    workspaceRoot = resolved;
    return { path: resolved, name: path.basename(resolved) };
  }

  function getRoot() {
    if (!workspaceRoot) {
      throw new Error('Open a workspace folder first.');
    }
    return workspaceRoot;
  }

  function getRootOrNull() {
    return workspaceRoot;
  }

  function clearRoot() {
    workspaceRoot = null;
  }

  async function resolveEntry(relativePath, { allowMissing = false } = {}) {
    const root = getRoot();
    if (typeof relativePath !== 'string' || relativePath.length === 0) {
      throw new Error('A workspace-relative path is required.');
    }

    const segments = relativePath.replaceAll('\\', '/').split('/');
    if (
      path.isAbsolute(relativePath) ||
      segments.some((segment) => !segment || segment === '.' || segment === '..')
    ) {
      throw new Error('The path must stay inside the selected workspace.');
    }

    const target = path.resolve(root, ...segments);
    const relative = path.relative(root, target);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new Error('The path must stay inside the selected workspace.');
    }

    let current = root;
    for (let index = 0; index < segments.length; index += 1) {
      current = path.join(current, segments[index]);
      try {
        const stats = await fs.lstat(current);
        if (stats.isSymbolicLink()) {
          throw new Error('Symbolic links are not supported in workspace file operations.');
        }
        if (index < segments.length - 1 && !stats.isDirectory()) {
          throw new Error('The parent path is not a directory.');
        }
      } catch (error) {
        if (error.code !== 'ENOENT') {
          throw error;
        }
        if (!allowMissing || index < segments.length - 1) {
          throw new Error('The requested workspace path does not exist.');
        }
      }
    }

    return target;
  }

  async function resolveDirectory(relativePath = '') {
    if (!relativePath) return getRoot();
    const directoryPath = await resolveEntry(relativePath);
    const stats = await fs.stat(directoryPath);
    if (!stats.isDirectory()) {
      throw new Error('The terminal working directory must be a folder.');
    }
    return directoryPath;
  }

  async function resolveFile(relativePath) {
    const filePath = await resolveEntry(relativePath);
    if (!(await fs.stat(filePath)).isFile()) throw new Error('The requested program must be a file.');
    return filePath;
  }

  async function listTree() {
    const root = getRoot();
    let entryCount = 0;

    async function readDirectory(directoryPath, relativeDirectory = '', depth = 0) {
      if (depth > MAX_TREE_DEPTH) {
        throw new Error(`Workspace folder nesting exceeds ${MAX_TREE_DEPTH} levels.`);
      }
      const entries = await fs.readdir(directoryPath, { withFileTypes: true });
      entries.sort((a, b) => {
        const aDirectory = a.isDirectory() ? 0 : 1;
        const bDirectory = b.isDirectory() ? 0 : 1;
        return aDirectory - bDirectory || a.name.localeCompare(b.name);
      });

      const nodes = [];
      for (const entry of entries) {
        if (entry.isSymbolicLink()) {
          continue;
        }
        if (entry.isDirectory() && EXCLUDED_DIRECTORIES.has(entry.name)) {
          continue;
        }

        entryCount += 1;
        if (entryCount > MAX_TREE_ENTRIES) {
          throw new Error(`Workspace contains more than ${MAX_TREE_ENTRIES} visible entries.`);
        }

        const relativePath = relativeDirectory
          ? `${relativeDirectory}/${entry.name}`
          : entry.name;
        if (entry.isDirectory()) {
          nodes.push({
            type: 'folder',
            id: relativePath,
            name: entry.name,
            children: await readDirectory(
              path.join(directoryPath, entry.name),
              relativePath,
              depth + 1
            )
          });
        } else if (entry.isFile()) {
          nodes.push({ type: 'file', path: relativePath });
        }
      }
      return nodes;
    }

    return readDirectory(root);
  }

  async function readFile(relativePath) {
    const filePath = await resolveEntry(relativePath);
    const stats = await fs.stat(filePath);
    if (!stats.isFile()) {
      throw new Error('Only regular files can be opened in the editor.');
    }
    if (stats.size > MAX_FILE_BYTES) {
      throw new Error(`Files larger than ${MAX_FILE_BYTES / 1024 / 1024} MB are not supported.`);
    }

    const bytes = await fs.readFile(filePath);
    if (path.extname(relativePath).toLowerCase() === '.pdf') {
      try {
        const parsed = await pdfParse(bytes);
        const text = typeof parsed?.text === 'string'
          ? parsed.text.replace(/\r\n/g, '\n').trim()
          : '';
        if (!text) throw new Error('The PDF contains no extractable text.');
        return text.slice(0, 20_000);
      } catch (error) {
        throw new Error(`This PDF could not be read: ${error.message}`);
      }
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new Error('This file is not valid UTF-8 text and cannot be opened in the editor.');
    }
  }

  async function readImage(relativePath) {
    const filePath = await resolveEntry(relativePath);
    const stats = await fs.stat(filePath);
    const mimeType = IMAGE_MIME_TYPES.get(path.extname(filePath).toLowerCase());
    if (!stats.isFile() || !mimeType) throw new Error('Only PNG, JPEG, and WebP workspace images can be attached.');
    if (stats.size > MAX_IMAGE_BYTES) throw new Error('Visual attachments must be 4 MB or smaller.');
    return { path: relativePath.replaceAll('\\', '/'), mimeType, dataUrl: `data:${mimeType};base64,${(await fs.readFile(filePath)).toString('base64')}` };
  }

  async function readLanguageFiles() {
    const languageExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
    const files = [];
    const visit = async (directoryPath, relativeDirectory = '', depth = 0) => {
      if (depth > MAX_TREE_DEPTH || files.length >= 400) return;
      const entries = await fs.readdir(directoryPath, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isSymbolicLink() || (entry.isDirectory() && EXCLUDED_DIRECTORIES.has(entry.name))) continue;
        const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name;
        if (entry.isDirectory()) await visit(path.join(directoryPath, entry.name), relativePath, depth + 1);
        else if (entry.isFile() && languageExtensions.has(path.extname(entry.name).toLowerCase())) {
          try { files.push({ path: relativePath, content: await readFile(relativePath) }); } catch { /* Skip oversized and non-text files. */ }
        }
      }
    };
    await visit(getRoot());
    return files;
  }

  async function getProjectContext(query = '') {
    if (typeof query !== 'string') {
      throw new Error('The project context query must be text.');
    }

    const tree = await listTree();
    const filePaths = [];
    const flattenTree = (nodes) => {
      for (const node of nodes) {
        if (node.type === 'folder') flattenTree(node.children || []);
        else if (!isExcludedFromProjectContext(node.path)) filePaths.push(node.path);
      }
    };
    flattenTree(tree);

    const sections = [`# Project: ${path.basename(getRoot())}`];
    let remainingChars = MAX_PROJECT_CONTEXT_CHARS - sections[0].length;
    const appendSection = (title, body) => {
      if (!body || remainingChars <= 0) return;
      const section = `\n\n## ${title}\n${body}`;
      sections.push(section.slice(0, remainingChars));
      remainingChars -= section.length;
    };

    const listedPaths = filePaths.slice(0, 160);
    appendSection(
      'Project structure',
      `${listedPaths.join('\n')}${filePaths.length > listedPaths.length ? '\n… additional files omitted' : ''}`
    );

    const manifests = filePaths
      .filter((relativePath) => {
        const basename = path.posix.basename(relativePath).toLowerCase();
        return CONTEXT_MANIFEST_NAMES.has(basename) || basename.endsWith('.csproj');
      })
      .slice(0, 8);
    const manifestContent = [];
    for (const relativePath of manifests) {
      const content = await readFile(relativePath);
      manifestContent.push(`${relativePath}\n${content.slice(0, 2400)}`);
    }
    appendSection('Dependencies and project manifests', manifestContent.join('\n\n'));

    const documentation = filePaths
      .filter((relativePath) => {
        const normalized = relativePath.toLowerCase();
        const basename = path.posix.basename(normalized);
        return ['readme.md', 'architecture.md', 'contributing.md'].includes(basename) ||
          (normalized.startsWith('docs/') && normalized.endsWith('.md'));
      })
      .slice(0, 4);
    const documentationContent = [];
    for (const relativePath of documentation) {
      const content = await readFile(relativePath);
      documentationContent.push(`${relativePath}\n${content.slice(0, 2000)}`);
    }
    appendSection('Project documentation', documentationContent.join('\n\n'));

    const terms = [...new Set(
      (query.slice(0, 1000).toLowerCase().match(/[a-z_][a-z0-9_]{3,}/g) || [])
        .filter((term) => !CONTEXT_STOP_WORDS.has(term))
    )].slice(0, 2);
    const codeMatches = new Map();
    for (const term of terms) {
      const results = await search(term, '', {
        extensions: CONTEXT_CODE_EXTENSIONS,
        skipSensitive: true,
        maxFiles: 1000
      });
      for (const result of results) {
        if (
          result.kind !== 'content' ||
          isExcludedFromProjectContext(result.path)
        ) continue;
        const key = `${result.path}:${result.line}`;
        if (!codeMatches.has(key)) codeMatches.set(key, result);
        if (codeMatches.size >= 8) break;
      }
      if (codeMatches.size >= 8) break;
    }
    const relevantCode = [...codeMatches.values()]
      .map((result) => `${result.path}:${result.line}: ${result.preview}`)
      .join('\n');
    appendSection('Relevant code matches', relevantCode);

    return {
      name: `${path.basename(getRoot())} project context`,
      content: sections.join('').slice(0, MAX_PROJECT_CONTEXT_CHARS)
    };
  }

  async function search(query, folder = '', { extensions, skipSensitive = false, maxFiles = Infinity } = {}) {
    if (typeof query !== 'string' || !query.trim()) {
      return [];
    }
    if (typeof folder !== 'string') {
      throw new Error('The search folder must be a workspace-relative path.');
    }
    const normalizedFolder = folder.replaceAll('\\', '/').replace(/^\/+|\/+$/g, '');
    const startPath = normalizedFolder ? await resolveEntry(normalizedFolder) : getRoot();
    if (normalizedFolder && !(await fs.stat(startPath)).isDirectory()) {
      throw new Error('Search scope must be a folder.');
    }
    const needle = query.trim().toLocaleLowerCase();
    const results = [];
    let filesVisited = 0;

    async function visit(directoryPath, relativeDirectory = '', depth = 0) {
      if (depth > MAX_TREE_DEPTH || results.length >= MAX_SEARCH_RESULTS || filesVisited >= maxFiles) return;
      const entries = await fs.readdir(directoryPath, { withFileTypes: true });
      for (const entry of entries) {
        if (results.length >= MAX_SEARCH_RESULTS || filesVisited >= maxFiles || entry.isSymbolicLink()) continue;
        if (entry.isDirectory() && EXCLUDED_DIRECTORIES.has(entry.name)) continue;
        const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          await visit(path.join(directoryPath, entry.name), relativePath, depth + 1);
          continue;
        }
        if (!entry.isFile()) continue;
        const workspacePath = normalizedFolder ? `${normalizedFolder}/${relativePath}` : relativePath;
        if (skipSensitive && isExcludedFromProjectContext(workspacePath)) continue;
        if (extensions && !extensions.has(path.extname(workspacePath).toLowerCase())) continue;
        filesVisited += 1;
        if (entry.name.toLocaleLowerCase().includes(needle)) {
          results.push({ path: workspacePath, kind: 'filename' });
        }
        if (results.length >= MAX_SEARCH_RESULTS) continue;
        try {
          const content = await readFile(workspacePath);
          const lines = content.split(/\r?\n/);
          for (let index = 0; index < lines.length && results.length < MAX_SEARCH_RESULTS; index += 1) {
            if (lines[index].toLocaleLowerCase().includes(needle)) {
              results.push({ path: workspacePath, kind: 'content', line: index + 1, preview: lines[index].trim().slice(0, 240) });
            }
          }
        } catch {
          // Binary, unreadable, or oversized files are intentionally not searched.
        }
      }
    }

    await visit(startPath);
    return results;
  }

  async function writeFile(relativePath, content) {
    if (typeof content !== 'string') {
      throw new Error('File contents must be text.');
    }
    if (Buffer.byteLength(content, 'utf8') > MAX_FILE_BYTES) {
      throw new Error(`Files larger than ${MAX_FILE_BYTES / 1024 / 1024} MB are not supported.`);
    }
    const filePath = await resolveEntry(relativePath, { allowMissing: true });
    let stats;
    try {
      stats = await fs.stat(filePath);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
    if (stats && !stats.isFile()) {
      throw new Error('Only regular files can be saved from the editor.');
    }
    await fs.writeFile(filePath, content, 'utf8');
    return { path: relativePath.replaceAll('\\', '/') };
  }

  async function applyChanges(changes) {
    if (!Array.isArray(changes) || changes.length === 0 || changes.length > 10) {
      throw new Error('Apply between one and ten proposed file changes at a time.');
    }

    const seenPaths = new Set();
    const prepared = [];
    for (const change of changes) {
      if (
        !change ||
        typeof change.path !== 'string' ||
        !['create', 'modify'].includes(change.operation) ||
        typeof change.content !== 'string' ||
        (change.operation === 'create' ? change.originalContent !== null : typeof change.originalContent !== 'string')
      ) {
        throw new Error('A proposed file change is invalid.');
      }
      const relativePath = change.path.replaceAll('\\', '/');
      const segments = relativePath.split('/');
      if (
        isExcludedFromProjectContext(relativePath) ||
        segments.some((segment) => EXCLUDED_DIRECTORIES.has(segment.toLowerCase())) ||
        Buffer.byteLength(change.content, 'utf8') > MAX_FILE_BYTES
      ) {
        throw new Error(`The proposed change for "${relativePath}" is not allowed or exceeds the file size limit.`);
      }
      if (seenPaths.has(relativePath)) throw new Error(`The proposal contains duplicate path "${relativePath}".`);
      seenPaths.add(relativePath);

      const target = await resolveEntry(relativePath, { allowMissing: change.operation === 'create' });
      if (change.operation === 'create') {
        try {
          await fs.lstat(target);
          throw new Error(`"${relativePath}" already exists; reject or regenerate the proposal.`);
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
        prepared.push({ relativePath, target, operation: 'create', content: change.content, originalContent: null });
      } else {
        const originalContent = await readFile(relativePath);
        if (originalContent !== change.originalContent) {
          throw new Error(`"${relativePath}" changed after the proposal was prepared. Refresh context and generate a new proposal.`);
        }
        prepared.push({ relativePath, target, operation: 'modify', content: change.content, originalContent });
      }
    }

    const applied = [];
    try {
      for (const change of prepared) {
        if (change.operation === 'create') {
          const handle = await fs.open(change.target, 'wx');
          applied.push(change);
          try {
            await handle.writeFile(change.content, 'utf8');
          } finally {
            await handle.close();
          }
        } else {
          applied.push(change);
          await fs.writeFile(change.target, change.content, 'utf8');
        }
      }
    } catch (error) {
      const rollbackErrors = [];
      for (const change of applied.reverse()) {
        try {
          if (change.operation === 'create') await fs.unlink(change.target);
          else await fs.writeFile(change.target, change.originalContent, 'utf8');
        } catch (rollbackError) {
          rollbackErrors.push(`${change.relativePath}: ${rollbackError.message}`);
        }
      }
      if (rollbackErrors.length) {
        throw new Error(`Applying the proposal failed: ${error.message}. Rollback was incomplete: ${rollbackErrors.join('; ')}`);
      }
      throw error;
    }
    return prepared.map(({ relativePath, operation }) => ({ path: relativePath, operation }));
  }

  async function createFile(relativePath) {
    const filePath = await resolveEntry(relativePath, { allowMissing: true });
    await fs.writeFile(filePath, '', { flag: 'wx' });
    return { path: relativePath.replaceAll('\\', '/') };
  }

  async function createFolder(relativePath) {
    const folderPath = await resolveEntry(relativePath, { allowMissing: true });
    await fs.mkdir(folderPath);
    return { path: relativePath.replaceAll('\\', '/') };
  }

  async function renameEntry(oldRelativePath, newRelativePath) {
    const oldPath = await resolveEntry(oldRelativePath);
    const newPath = await resolveEntry(newRelativePath, { allowMissing: true });
    if (oldPath === newPath) {
      throw new Error('Choose a different name.');
    }
    try {
      await fs.lstat(newPath);
      throw new Error('An entry with that name already exists.');
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
    await fs.rename(oldPath, newPath);
    return {
      oldPath: oldRelativePath.replaceAll('\\', '/'),
      path: newRelativePath.replaceAll('\\', '/')
    };
  }

  async function deleteEntry(relativePath, backupRoot) {
    const entryPath = await resolveEntry(relativePath);
    if (backupRoot) {
      const token = randomUUID();
      const backupPath = path.join(backupRoot, token);
      await fs.mkdir(backupRoot, { recursive: true });
      try {
        await fs.rename(entryPath, backupPath);
      } catch (error) {
        if (error.code !== 'EXDEV') throw error;
        await fs.cp(entryPath, backupPath, { recursive: true, errorOnExist: true });
        await fs.rm(entryPath, { recursive: true });
      }
      deletedEntries.set(token, {
        backupPath,
        root: getRoot(),
        relativePath: relativePath.replaceAll('\\', '/')
      });
      return { token, path: relativePath.replaceAll('\\', '/') };
    }
    const stats = await fs.lstat(entryPath);
    if (stats.isDirectory()) {
      await fs.rm(entryPath, { recursive: true });
    } else {
      await fs.unlink(entryPath);
    }
  }

  async function undoDelete(token) {
    const deleted = deletedEntries.get(token);
    if (!deleted || deleted.root !== getRoot()) {
      throw new Error('The deleted workspace entry is no longer available to restore.');
    }
    const destination = await resolveEntry(deleted.relativePath, { allowMissing: true });
    try {
      await fs.lstat(destination);
      throw new Error('A file or folder with the deleted name already exists.');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    try {
      await fs.rename(deleted.backupPath, destination);
    } catch (error) {
      if (error.code !== 'EXDEV') throw error;
      await fs.cp(deleted.backupPath, destination, { recursive: true, errorOnExist: true });
      await fs.rm(deleted.backupPath, { recursive: true });
    }
    deletedEntries.delete(token);
    return { path: deleted.relativePath };
  }

  function toRelativePath(absolutePath) {
    const root = getRoot();
    const relative = path.relative(root, absolutePath);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new Error('The selected path is outside the workspace folder.');
    }
    return relative.split(path.sep).join('/');
  }

  return {
    setRoot,
    getRoot,
    getRootOrNull,
    clearRoot,
    resolveDirectory,
    resolveFile,
    listTree,
    search,
    getProjectContext,
    readFile,
    readImage,
    readLanguageFiles,
    writeFile,
    applyChanges,
    createFile,
    createFolder,
    renameEntry,
    deleteEntry,
    undoDelete,
    toRelativePath
  };
}

module.exports = { createWorkspaceFiles };
