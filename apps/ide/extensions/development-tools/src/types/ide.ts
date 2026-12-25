export type FileLanguage =
  | 'c'
  | 'cpp'
  | 'css'
  | 'go'
  | 'html'
  | 'ini'
  | 'java'
  | 'javascript'
  | 'javascriptreact'
  | 'json'
  | 'markdown'
  | 'plaintext'
  | 'python'
  | 'rust'
  | 'shell'
  | 'sql'
  | 'typescript'
  | 'typescriptreact'
  | 'xml'
  | 'yaml';

export interface WorkspaceFile {
  path: string;
  name: string;
  crumbs: string[];
  lang: FileLanguage;
  content: string;
  diskBacked?: boolean;
  externalPath?: string;
  externalToken?: string;
  loaded?: boolean;
  savedContent?: string;
  isDirty?: boolean;
}

export interface EditorSelectionContext {
  path: string;
  startLine: number;
  endLine: number;
  text: string;
}

export interface TreeFolderNode {
  type: 'folder';
  id: string;
  name: string;
  dot?: boolean;
  children?: TreeNode[];
}

export interface TreeFileNode {
  type: 'file';
  path: string;
}

export type TreeNode = TreeFolderNode | TreeFileNode;

export type SidebarView = 'explorer' | 'search' | 'source-control' | 'settings';

export interface WorkspaceSearchResult {
  path: string;
  kind: 'filename' | 'content';
  line?: number;
  preview?: string;
}
