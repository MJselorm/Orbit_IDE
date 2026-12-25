declare module '../../intent-router.cjs' {
  export interface IntentRoute {
    intent: string;
    target: 'chat' | 'agents';
    suggestedCodingMode: 'ask' | 'explain' | 'generate' | 'fix' | 'refactor' | 'create' | 'modify';
    suggestedWorkflow: 'explore' | 'plan' | 'requirements' | 'implement' | 'investigate' | 'review' | 'document';
    needsWorkspace: boolean;
    needsExternalTool: boolean;
    ambiguous: boolean;
    clarification: string | null;
  }

  export function classifyIntent(options: {
    prompt: string;
    hasWorkspace?: boolean;
    hasSelectedCode?: boolean;
    attachmentKinds?: string[];
  }): IntentRoute;
}
