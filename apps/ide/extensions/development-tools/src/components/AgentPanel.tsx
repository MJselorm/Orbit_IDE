import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Bot, CheckCircle2, Clock3, FilePlus2, LoaderCircle, Plus, RefreshCw, Square, Trash2 } from 'lucide-react';
import { MarkdownMessage } from './MarkdownMessage';
import type {
  AgentTask,
  AgentTaskAction,
  AgentTaskEvent,
  AgentTaskStatus,
  AgentTaskSummary,
  AgentWorkflow,
  AgentCommandEvent,
  AgentCommandReview,
  AIProvider,
  AIProviderConfig
} from '../types/bridge';
import type { EditorSelectionContext } from '../types/ide';
// @ts-ignore - Intent routing is implemented in the shared CommonJS testable module.
import { classifyIntent, resolveWorkflow } from '../../intent-router.cjs';

interface AgentPanelProps {
  workspaceId: string | null;
  initialRequest?: { id: string; prompt: string } | null;
  selectedCodeContext?: EditorSelectionContext | null;
}

const ACTIVE_STATUSES = new Set<AgentTaskStatus>(['queued', 'running']);
const WORKFLOWS: Array<{ id: AgentWorkflow; label: string }> = [
  { id: 'explore', label: 'Project Explorer' },
  { id: 'plan', label: 'Planner Agent' },
  { id: 'requirements', label: 'Requirements Analyst' },
  { id: 'implement', label: 'Developer Agent' },
  { id: 'investigate', label: 'Error Investigator' },
  { id: 'test', label: 'Testing Agent' },
  { id: 'review', label: 'Reviewer Agent' },
  { id: 'document', label: 'Documentation Agent' }
];

function messageFromError(error: unknown): string {
  return error instanceof Error ? error.message : 'The agent task request failed.';
}

function readableStatus(status: AgentTaskStatus): string {
  return status.replaceAll('_', ' ');
}

function agentName(workflow: string): string {
  return WORKFLOWS.find((item) => item.id === workflow)?.label
    || workflow.replaceAll('_', ' ');
}

function validateContextAttachmentPath(filePath: string): void {
  const segments = filePath.replaceAll('\\', '/').toLowerCase().split('/');
  if (segments.some((segment) =>
    segment.startsWith('.env') ||
    ['secrets', 'credentials'].includes(segment) ||
    /\.(pem|key|p12|pfx)$/.test(segment)
  )) {
    throw new Error('Secret and credential files cannot be attached as project context.');
  }
}

function attachmentContext(file: { path: string; content: string }): string {
  const truncated = file.content.length > 20_000;
  return `Selected file: ${file.path}\n${file.content.slice(0, 20_000)}${truncated ? '\n[File content truncated for context.]' : ''}`;
}

function eventLabel(event: AgentTaskEvent): string {
  if (event.event_type === 'agent.handoff') {
    const from = event.payload.from_workflow;
    const to = event.payload.to_workflow;
    if (typeof from === 'string' && typeof to === 'string') {
      return `${agentName(from)} → ${agentName(to)}`;
    }
  }
  const labels: Record<string, string> = {
    'task.created': 'Task created',
    'task.resumed': 'Task resumed',
    'task.completed': 'Task completed',
    'task.failed': 'Task failed',
    'task.cancelled': 'Task cancelled',
    'task.cancellation_requested': 'Cancellation requested',
    'task.status_changed': 'Task status changed',
    'task.activity_stream_error': 'Activity stream interrupted',
    'provider.request_pending': 'Provider request queued',
    'provider.request_submitted': 'Provider request submitted',
    'provider.request_succeeded': 'Provider response received',
    'provider.request_failed': 'Provider request failed',
    'provider.outcome_unknown': 'Provider outcome needs review',
    'provider.credential_required': 'Credentials needed to resume',
    'provider.retry_confirmed': 'Retry confirmed',
    'provider.attempt_status_changed': 'Provider attempt status changed',
    'agent.action.status_changed': 'Agent action status changed',
    'agent.action.result_processed': 'Agent action result processed'
  };
  return labels[event.event_type] || event.event_type.replaceAll('.', ' ');
}

function eventDetails(event: AgentTaskEvent): string | undefined {
  if (event.event_type !== 'agent.handoff' || !Array.isArray(event.payload.dependencies)) return undefined;
  const dependencies = event.payload.dependencies.filter((value): value is string => typeof value === 'string');
  return dependencies.length
    ? `Prerequisites: ${dependencies.map(agentName).join(', ')}`
    : undefined;
}

export const AgentPanel: React.FC<AgentPanelProps> = ({
  workspaceId,
  initialRequest = null,
  selectedCodeContext = null
}) => {
  const [provider, setProvider] = useState<AIProvider>();
  const [providerConfig, setProviderConfig] = useState<AIProviderConfig>();
  const [modelId, setModelId] = useState('');
  const [tasks, setTasks] = useState<AgentTaskSummary[]>([]);
  const [hasMoreTasks, setHasMoreTasks] = useState(false);
  const [loadingOlderTasks, setLoadingOlderTasks] = useState(false);
  const [task, setTask] = useState<AgentTask>();
  const [events, setEvents] = useState<AgentTaskEvent[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [workflow, setWorkflow] = useState<AgentWorkflow | 'auto'>('auto');
  const [includeProjectContext, setIncludeProjectContext] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<Array<{ path: string; content: string }>>([]);
  const [commandReviews, setCommandReviews] = useState<Record<string, AgentCommandReview>>({});
  const [commandReviewErrors, setCommandReviewErrors] = useState<Record<string, string>>({});
  const [commandOutputs, setCommandOutputs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(Boolean(workspaceId));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');
  const reviewedActions = useRef(new Set<string>());
  const updateLock = useRef(false);
  const taskRef = useRef<AgentTask | undefined>(undefined);
  const eventCursor = useRef(0);
  const consumedInitialRequests = useRef(new Set<string>());
  const workspaceIdRef = useRef(workspaceId);
  workspaceIdRef.current = workspaceId;

  const configured = Boolean(modelId && (providerConfig?.hasApiKey || provider?.hasApiKey));
  const isActive = Boolean(task && ACTIVE_STATUSES.has(task.status));
  const latestAttempt = task?.attempts.at(-1);
  const pendingAttempt = task?.attempts.find((attempt) => attempt.status === 'PENDING');
  const retryableAttempt = latestAttempt &&
    (latestAttempt.status === 'FAILED' || latestAttempt.status === 'OUTCOME_UNKNOWN')
    ? latestAttempt
    : undefined;
  const canContinue = Boolean(
    task && ['completed', 'failed', 'cancelled'].includes(task.status) &&
    configured && !submitting && prompt.trim()
  );
  const delegatedWorkflows = task
    ? [...new Set(task.messages
      .filter((message) => message.role === 'user')
      .map((message) => message.workflow))]
    : [];

  const refreshTasks = useCallback(async () => {
    const bridge = window.orbitBridge;
    if (!bridge || !workspaceId) return;
    try {
      const listed = await bridge.getAgentTasks();
      if (workspaceIdRef.current !== workspaceId) return;
      setTasks((previous) => {
        const latestIds = new Set(listed.map((item) => item.id));
        return [
          ...listed,
          ...previous.filter((item) => item.workspace_id === workspaceId && !latestIds.has(item.id))
        ]
          .sort((left, right) => right.updated_at.localeCompare(left.updated_at));
      });
      setHasMoreTasks(listed.length === 50);
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(messageFromError(error));
    }
  }, [workspaceId]);

  useEffect(() => {
    if (!initialRequest || consumedInitialRequests.current.has(initialRequest.id)) return;
    if (!workspaceId || !configured || submitting) return;
    const bridge = window.orbitBridge;
    if (!bridge) return;

    consumedInitialRequests.current.add(initialRequest.id);
    let active = true;
    const route = classifyIntent({
      prompt: initialRequest.prompt,
      hasWorkspace: true,
      hasSelectedCode: Boolean(selectedCodeContext?.text.trim()),
      attachmentKinds: []
    });
    const selectedWorkflow = resolveWorkflow(route.suggestedWorkflow, 'auto');
    setSubmitting(true);
    setErrorMessage('');
    setNotice(`Orbit selected ${agentName(selectedWorkflow)} automatically. Destructive or external actions will require approval.`);
    void (async () => {
      try {
        const contextParts: string[] = [];
        if (selectedCodeContext?.text.trim()) {
          contextParts.push(
            `Active selected code: ${selectedCodeContext.path}:${selectedCodeContext.startLine}-${selectedCodeContext.endLine}\n${selectedCodeContext.text}`
          );
        }
        const projectContext = await bridge.getProjectContext(initialRequest.prompt);
        contextParts.push(`${projectContext.name}\n${projectContext.content}`);
        const created = await bridge.createAgentTask({
          requestId: window.crypto.randomUUID(),
          prompt: initialRequest.prompt,
          context: contextParts.join('\n\n').slice(0, 190_000),
          modelId,
          workflow: selectedWorkflow
        });
        if (!active) return;
        setPrompt('');
        setAttachedFiles([]);
        setSelectedTaskId(created.id);
        setTask(created);
        setEvents([]);
        await refreshTasks();
      } catch (error) {
        if (active) setErrorMessage(messageFromError(error));
      } finally {
        if (active) setSubmitting(false);
      }
    })();
    return () => { active = false; };
  }, [initialRequest, workspaceId, configured, modelId, selectedCodeContext, refreshTasks]);

  useEffect(() => {
    if (!workspaceId) {
      setLoading(false);
      setTasks([]);
      setTask(undefined);
      setEvents([]);
      setSelectedTaskId('');
      setErrorMessage('Open a workspace to create and view agent tasks.');
      return;
    }
    let active = true;
    updateLock.current = false;
    taskRef.current = undefined;
    setLoading(true);
    setErrorMessage('');
    setSelectedTaskId('');
    setTasks([]);
    setHasMoreTasks(false);
    void Promise.all([
      window.orbitBridge?.getAIProviders(),
      window.orbitBridge?.getAIProviderConfigs(),
      window.orbitBridge?.getAgentTasks()
    ]).then(([availableProviders, configs, listed]) => {
      if (!active) return;
      const selectedProvider = availableProviders?.find((item) => item.id === 'openrouter');
      if (!selectedProvider) throw new Error('The OpenRouter provider is unavailable.');
      const configuration = configs?.find((item) => item.providerId === selectedProvider.id);
      const selectedModel = selectedProvider.allowedModels?.find(({ id }) => id === configuration?.model)?.id
        || selectedProvider.defaultModel
        || '';
      setProvider(selectedProvider);
      setProviderConfig(configuration);
      setModelId(selectedModel);
      setTasks(listed || []);
      setHasMoreTasks((listed?.length || 0) === 50);
      if (listed?.length) setSelectedTaskId(listed[0].id);
    }).catch((error: unknown) => {
      if (active) setErrorMessage(messageFromError(error));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [workspaceId]);

  useEffect(() => {
    taskRef.current = undefined;
    eventCursor.current = 0;
    setTask(undefined);
    setEvents([]);
    setAttachedFiles([]);
    setCommandOutputs({});
  }, [selectedTaskId]);

  useEffect(() => {
    if (!selectedTaskId || !workspaceId) {
      setTask(undefined);
      setEvents([]);
      return;
    }
    const selectedSummary = tasks.find((item) => item.id === selectedTaskId);
    if (!selectedSummary || selectedSummary.workspace_id !== workspaceId) {
      setSelectedTaskId('');
      setTask(undefined);
      setEvents([]);
      return;
    }
    const bridge = window.orbitBridge;
    if (!bridge) return;
    let active = true;
    const refresh = async () => {
      if (updateLock.current) return;
      updateLock.current = true;
      try {
        const [detail, newEvents] = await Promise.all([
          bridge.getAgentTask(selectedTaskId),
          bridge.getAgentTaskEvents(selectedTaskId, eventCursor.current)
        ]);
        if (!active) return;
        if (newEvents.length) eventCursor.current = newEvents[newEvents.length - 1].id;
        setTask(detail);
        taskRef.current = detail;
        setEvents((previous) => [...previous, ...newEvents]);
        setTasks((previous) => previous
          .map((item) => item.id === detail.id ? detail : item)
          .sort((left, right) => right.updated_at.localeCompare(left.updated_at)));
        setErrorMessage('');
      } catch (error) {
        if (active) {
          const message = messageFromError(error);
          if (message.includes('does not belong to the currently open workspace')) {
            taskRef.current = undefined;
            setTasks((previous) => previous.filter((item) => item.id !== selectedTaskId));
            setSelectedTaskId('');
            setTask(undefined);
            setEvents([]);
            setNotice('That saved task belongs to another workspace and was removed from this task list.');
            setErrorMessage('');
          } else {
            setErrorMessage(message);
          }
        }
      } finally {
        updateLock.current = false;
      }
    };
    void refresh();
    const interval = window.setInterval(() => {
      if (taskRef.current && (
        ACTIVE_STATUSES.has(taskRef.current.status) ||
        taskRef.current.actions.some((action) => action.status === 'RUNNING')
      )) void refresh();
    }, 1200);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [selectedTaskId, workspaceId, tasks]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge || !selectedTaskId || !workspaceId) return;
    let active = true;
    const receive = bridge.onAgentTaskEvent((event) => {
      if (!active || event.task_id !== selectedTaskId) return;
      eventCursor.current = Math.max(eventCursor.current, event.id);
      setEvents((previous) => previous.some((item) => item.id === event.id)
        ? previous
        : [...previous, event].sort((left, right) => left.id - right.id));
      if (event.event_type.startsWith('task.') ||
          event.event_type.startsWith('provider.') ||
          event.event_type.startsWith('agent.action.')) {
        void bridge.getAgentTask(selectedTaskId).then((detail) => {
          if (!active) return;
          setTask(detail);
          taskRef.current = detail;
        }).catch(() => {});
      }
    });
    void bridge.subscribeAgentTaskEvents(selectedTaskId, eventCursor.current).catch((error: unknown) => {
      if (!active) return;
      const message = messageFromError(error);
      if (message.includes('does not belong to the currently open workspace')) {
        taskRef.current = undefined;
        setTasks((previous) => previous.filter((item) => item.id !== selectedTaskId));
        setSelectedTaskId('');
        setTask(undefined);
        setEvents([]);
        setNotice('That saved task belongs to another workspace and was removed from this task list.');
        setErrorMessage('');
      } else {
        setErrorMessage(message);
      }
    });
    return () => {
      active = false;
      receive();
      void bridge.unsubscribeAgentTaskEvents(selectedTaskId);
    };
  }, [selectedTaskId, workspaceId]);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    return bridge.onAgentCommandEvent((event: AgentCommandEvent) => {
      if (event.type === 'data') {
        setCommandOutputs((previous) => ({
          ...previous,
          [event.actionId]: `${previous[event.actionId] || ''}${event.data || ''}`
        }));
      } else if (event.type === 'error') {
        setErrorMessage(event.data || 'The command result could not be saved.');
      } else if (event.type === 'exit') {
        if (taskRef.current?.id === event.taskId) {
          void bridge.getAgentTask(event.taskId).then((detail) => {
            setTask(detail);
            taskRef.current = detail;
          }).catch((error: unknown) => setErrorMessage(messageFromError(error)));
        }
      }
    });
  }, []);

  useEffect(() => {
    const bridge = window.orbitBridge;
    if (!bridge || !task) return;
    for (const action of task.actions) {
      if (action.kind !== 'command' || action.status !== 'PROPOSED' || reviewedActions.current.has(action.id)) continue;
      reviewedActions.current.add(action.id);
      void bridge.getAgentCommandReview(task.id, action.id).then((review) => {
        setCommandReviews((previous) => ({ ...previous, [action.id]: review }));
      }).catch((error: unknown) => {
        setCommandReviewErrors((previous) => ({
          ...previous,
          [action.id]: messageFromError(error)
        }));
        setErrorMessage(messageFromError(error));
      });
    }
  }, [task]);

  const refreshProviderConfig = async () => {
    const bridge = window.orbitBridge;
    if (!bridge || !provider) return;
    const config = (await bridge.getAIProviderConfigs()).find((item) => item.providerId === provider.id);
    setProviderConfig(config);
  };

  const loadOlderTasks = async () => {
    const bridge = window.orbitBridge;
    const oldest = tasks.at(-1);
    if (!bridge || !oldest || loadingOlderTasks) return;
    setLoadingOlderTasks(true);
    setErrorMessage('');
    try {
      const older = await bridge.getAgentTasks(oldest.updated_at);
      if (workspaceIdRef.current !== workspaceId) return;
      setTasks((previous) => {
        const currentWorkspaceTasks = previous.filter((item) => item.workspace_id === workspaceId);
        const knownIds = new Set(currentWorkspaceTasks.map((item) => item.id));
        return [
          ...currentWorkspaceTasks,
          ...older.filter((item) => item.workspace_id === workspaceId && !knownIds.has(item.id))
        ];
      });
      setHasMoreTasks(older.length === 50);
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setLoadingOlderTasks(false);
    }
  };

  const selectModel = async (value: string) => {
    const bridge = window.orbitBridge;
    if (!bridge || !provider?.allowedModels?.some(({ id }) => id === value)) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      await bridge.setAIProviderConfig(provider.id, { model: value });
      setModelId(value);
      await refreshProviderConfig();
      setNotice('Model selected. Existing task history and context are unchanged.');
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const createTask = async () => {
    const bridge = window.orbitBridge;
    const content = prompt.trim();
    if (!bridge || !content || !workspaceId || !configured || submitting) return;
    const route = classifyIntent({
      prompt: content,
      hasWorkspace: Boolean(workspaceId),
      attachmentKinds: []
    });
    if (route.ambiguous) {
      setErrorMessage(route.clarification || 'Please clarify what you want me to do.');
      return;
    }
    const selectedWorkflow = resolveWorkflow(route.suggestedWorkflow, workflow);
    setSubmitting(true);
    setErrorMessage('');
    setNotice('');
    try {
      const contextParts: string[] = [];
      if (includeProjectContext) {
        const selectedContext = await bridge.getProjectContext(content);
        contextParts.push(`${selectedContext.name}\n${selectedContext.content}`);
      }
      contextParts.push(...attachedFiles.map(attachmentContext));
      const created = await bridge.createAgentTask({
        requestId: window.crypto.randomUUID(),
        prompt: content,
        context: contextParts.join('\n\n').slice(0, 190_000),
        modelId,
        workflow: selectedWorkflow
      });
      setPrompt('');
      setAttachedFiles([]);
      setSelectedTaskId(created.id);
      setTask(created);
      setEvents([]);
      await refreshTasks();
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const continueTask = async () => {
    const bridge = window.orbitBridge;
    const content = prompt.trim();
    if (!bridge || !task || !content || !canContinue) return;
    const route = classifyIntent({
      prompt: content,
      hasWorkspace: Boolean(workspaceId),
      attachmentKinds: []
    });
    if (route.ambiguous) {
      setErrorMessage(route.clarification || 'Please clarify what you want me to do.');
      return;
    }
    const selectedWorkflow = resolveWorkflow(route.suggestedWorkflow, workflow);
    setSubmitting(true);
    setErrorMessage('');
    setNotice('');
    try {
      const contextParts: string[] = [];
      if (includeProjectContext) {
        const selectedContext = await bridge.getProjectContext(content);
        contextParts.push(`${selectedContext.name}\n${selectedContext.content}`);
      }
      contextParts.push(...attachedFiles.map(attachmentContext));
      const updated = await bridge.addAgentTaskMessage(task.id, {
        requestId: window.crypto.randomUUID(),
        content,
        modelId,
        context: contextParts.join('\n\n').slice(0, 100_000),
        workflow: selectedWorkflow
      });
      setPrompt('');
      setAttachedFiles([]);
      setTask(updated);
      await refreshTasks();
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const cancelTask = async () => {
    const bridge = window.orbitBridge;
    if (!bridge || !task || !isActive) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      setTask(await bridge.cancelAgentTask(task.id));
      setNotice('Cancellation requested.');
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const resumePending = async () => {
    const bridge = window.orbitBridge;
    if (!bridge || !task || !pendingAttempt) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      setTask(await bridge.resumeAgentTask(task.id, pendingAttempt.request_id));
      setNotice('The unsubmitted request has been resumed safely.');
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const retryAttempt = async () => {
    const bridge = window.orbitBridge;
    if (!bridge || !task || !retryableAttempt) return;
    const unknownOutcome = retryableAttempt.status === 'OUTCOME_UNKNOWN';
    if (unknownOutcome && !window.confirm(
      'The provider may already have processed this request. Retrying could duplicate a charge. Retry anyway?'
    )) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      setTask(await bridge.retryAgentTask(task.id, retryableAttempt.request_id, {
        requestId: window.crypto.randomUUID(),
        modelId,
        confirmRetry: true,
        confirmUnknownOutcome: unknownOutcome
      }));
      setNotice('A new provider attempt has been queued.');
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const deleteTask = async () => {
    const bridge = window.orbitBridge;
    if (!bridge || !task || isActive) return;
    if (!window.confirm('Delete this task and its retained conversation history?')) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      await bridge.deleteAgentTask(task.id);
      const remaining = tasks.filter((item) => item.id !== task.id);
      setTasks(remaining);
      setSelectedTaskId(remaining[0]?.id || '');
      setNotice('Task history deleted.');
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const attachWorkspaceFile = async () => {
    const bridge = window.orbitBridge;
    if (!bridge || submitting) return;
    setErrorMessage('');
    try {
      const selected = await bridge.openWorkspaceFile();
      if (!selected) return;
      validateContextAttachmentPath(selected.path);
      if (attachedFiles.some((file) => file.path === selected.path)) {
        setNotice('That file is already attached.');
        return;
      }
      if (attachedFiles.length >= 5) throw new Error('Attach no more than five files per turn.');
      setAttachedFiles((previous) => [
        ...previous,
        { path: selected.path, content: selected.content.slice(0, 20_001) }
      ]);
    } catch (error) {
      setErrorMessage(messageFromError(error));
    }
  };

  const refreshSelectedTask = async (taskId: string) => {
    const bridge = window.orbitBridge;
    if (!bridge) return;
    const updated = await bridge.getAgentTask(taskId);
    setTask(updated);
    taskRef.current = updated;
  };

  const rejectAction = async (action: AgentTaskAction) => {
    const bridge = window.orbitBridge;
    if (!bridge || !task) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      await bridge.rejectAgentAction(task.id, action.id);
      await refreshSelectedTask(task.id);
      setNotice('The proposed action was rejected.');
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const applyFileAction = async (action: AgentTaskAction) => {
    const bridge = window.orbitBridge;
    if (!bridge || !task || !['PROPOSED', 'APPROVED'].includes(action.status)) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      if (action.status === 'PROPOSED') await bridge.approveAgentAction(task.id, action.id);
      await bridge.startAgentAction(task.id, action.id);
      await bridge.applyAgentFileAction(task.id, action.id);
      await refreshSelectedTask(task.id);
      setNotice('The approved file changes were applied.');
    } catch (error) {
      setErrorMessage(messageFromError(error));
      await refreshSelectedTask(task.id).catch(() => undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const runCommandAction = async (action: AgentTaskAction) => {
    const bridge = window.orbitBridge;
    const review = commandReviews[action.id];
    if (!bridge || !task || !review || !['PROPOSED', 'APPROVED'].includes(action.status)) return;
    setSubmitting(true);
    setErrorMessage('');
    setCommandOutputs((previous) => ({ ...previous, [action.id]: '' }));
    try {
      if (action.status === 'PROPOSED') await bridge.approveAgentAction(task.id, action.id);
      await bridge.startAgentAction(task.id, action.id);
      await bridge.runAgentCommand(task.id, action.id);
      await refreshSelectedTask(task.id);
    } catch (error) {
      setErrorMessage(messageFromError(error));
      await refreshSelectedTask(task.id).catch(() => undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const cancelCommandAction = async (action: AgentTaskAction) => {
    const bridge = window.orbitBridge;
    if (!bridge || !task) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      await bridge.cancelAgentCommand(task.id, action.id);
      setNotice('Command cancellation requested.');
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const submit = () => {
    if (task) void continueTask();
    else void createTask();
  };

  return (
    <div className="agent-workspace" aria-label="Agent task manager">
      <div className="agent-toolbar">
        <div className="agent-toolbar-row">
          <label>
            Task
            <select
              aria-label="Select agent task"
              value={selectedTaskId}
              onChange={(event) => setSelectedTaskId(event.target.value)}
              disabled={submitting}
            >
              <option value="">{loading ? 'Loading tasks…' : 'New task'}</option>
              {tasks.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title || 'Untitled task'} · {readableStatus(item.status)}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="icon-btn" title="Refresh task history" aria-label="Refresh task history" onClick={() => void refreshTasks()} disabled={loading || submitting}>
            <RefreshCw size={14} />
          </button>
          <button type="button" className="icon-btn" title="Create task" aria-label="Create task" onClick={() => { setSelectedTaskId(''); setTask(undefined); setEvents([]); }} disabled={!workspaceId || submitting}>
            <Plus size={16} />
          </button>
        </div>
        <div className="agent-toolbar-row">
          <span className="agent-auto-routing" title="Orbit selects the agent and tool from the request">
            <Bot size={12} /> Auto-select agent and tool
          </span>
          <label>
            Model
            <select
              aria-label="Agent model"
              value={modelId}
              onChange={(event) => void selectModel(event.target.value)}
              disabled={submitting || !provider?.allowedModels?.length}
            >
              {provider?.allowedModels?.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
            </select>
          </label>
        </div>
        {hasMoreTasks && (
          <button type="button" className="agent-load-older" onClick={() => void loadOlderTasks()} disabled={loadingOlderTasks}>
            {loadingOlderTasks ? 'Loading older tasks…' : 'Load older tasks'}
          </button>
        )}
      </div>
      {!configured && workspaceId && (
        <div className="agent-feedback" role="status">Configure an OpenRouter API key in Chat settings before creating tasks.</div>
      )}
      <div className="agent-content">
        <section className="agent-detail" aria-label="Selected task">
          {!task ? (
            <div className="agent-empty">
              <Bot size={24} />
              <strong>Start an agent task</strong>
              <span>Tasks and their execution history are stored locally.</span>
            </div>
          ) : (
            <>
              <div className="agent-task-heading">
                <span className={`agent-status ${task.status}`}><Clock3 size={12} />{readableStatus(task.status)}</span>
                <span title={task.id}>{task.id.slice(0, 8)}</span>
                <button type="button" className="icon-btn" title="Delete task history" aria-label="Delete task history" onClick={() => void deleteTask()} disabled={isActive || submitting}><Trash2 size={13} /></button>
              </div>
              {delegatedWorkflows.length > 0 && (
                <div className="agent-delegations" aria-label="Agents involved in this task">
                  <div className="agent-section-heading">AGENTS INVOLVED <span>{delegatedWorkflows.length}</span></div>
                  <div className="agent-delegation-list">
                    {delegatedWorkflows.map((item, index) => (
                      <React.Fragment key={item}>
                        {index > 0 && <span className="agent-delegation-arrow" aria-hidden="true">→</span>}
                        <span className="agent-delegation-role">{agentName(item)}</span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}
              <div className="agent-messages">
                {task.messages.map((message) => (
                  <article className={`agent-message ${message.role}`} key={message.id}>
                    <div className="agent-message-meta">
                      <strong>{message.role === 'user' ? 'You' : agentName(message.workflow)}</strong>
                      {message.role === 'user' && <small>Delegated to {agentName(message.workflow)}</small>}
                      {message.model_id && <small>{message.model_id}</small>}
                    </div>
                    {message.role === 'assistant'
                      ? <MarkdownMessage content={message.content} onCopyError={setErrorMessage} />
                      : <p>{message.content}</p>}
                    {message.role === 'user' && message.context && (
                      <details className="agent-message-context">
                        <summary>Selected context ({message.context.length.toLocaleString()} characters)</summary>
                        <pre>{message.context}</pre>
                      </details>
                    )}
                  </article>
                ))}
                {task.actions.map((action) => {
                  const changes = Array.isArray(action.payload.changes)
                    ? action.payload.changes as Array<Record<string, unknown>>
                    : [];
                  const reason = typeof action.payload.reason === 'string' ? action.payload.reason : '';
                  const resultDetail = typeof action.result?.detail === 'string' ? action.result.detail : '';
                  const commandReview = commandReviews[action.id];
                  const storedCommandOutput = [
                    action.result?.stdout,
                    action.result?.stderr
                  ].filter((value): value is string => typeof value === 'string' && value.length > 0).join('\n');
                  const visibleCommandOutput = commandOutputs[action.id] ?? storedCommandOutput;
                  return (
                    <article className="agent-action-card" key={action.id}>
                      <div className="agent-action-heading">
                        <strong>{action.kind === 'file_changes' ? 'Proposed file changes' : 'Proposed command'}</strong>
                        <span className={`agent-action-status ${action.status.toLowerCase()}`}>{action.status.toLowerCase().replaceAll('_', ' ')}</span>
                      </div>
                      {reason && <p>{reason}</p>}
                      {action.kind === 'file_changes' && changes.map((change, index) => (
                        <details className="agent-change-preview" key={`${String(change.path)}-${index}`}>
                          <summary>{String(change.operation)} · {String(change.path)}</summary>
                          {change.operation === 'modify' && (
                            <>
                              <strong>Current contents</strong>
                              <pre>{String(change.original_content ?? '')}</pre>
                            </>
                          )}
                          <strong>Proposed contents</strong>
                          <pre>{String(change.content ?? '')}</pre>
                        </details>
                      ))}
                      {action.kind === 'command' && (
                        <>
                          {commandReview ? (
                            <>
                              <div><strong>Command</strong><pre>{commandReview.command}</pre></div>
                              <div><strong>Working directory</strong><pre>{commandReview.cwd || '.'}</pre></div>
                              <div><strong>Reason</strong><p>{commandReview.reason}</p></div>
                              <p className="agent-muted">
                                {commandReview.classifications.length
                                  ? `Risk classifications: ${commandReview.classifications.join(', ')}`
                                  : 'Risk classifications: standard workspace command'}
                              </p>
                              {commandReview.script ? (
                                <div>
                                  <strong>Verified {commandReview.script.path} · {commandReview.script.name}</strong>
                                  <pre>{commandReview.script.contents}</pre>
                                </div>
                              ) : (
                                <p className="agent-muted">No package script is invoked. Review the exact command above.</p>
                              )}
                              {action.status === 'PROPOSED' && (
                                <p className="agent-approval-scope">Approval applies only to this reviewed command.</p>
                              )}
                            </>
                          ) : action.status === 'PROPOSED' ? (
                            <p className={commandReviewErrors[action.id] ? 'agent-action-result' : 'agent-muted'}>
                              {commandReviewErrors[action.id] || 'Verifying the command and any referenced package script…'}
                            </p>
                          ) : null}
                          {visibleCommandOutput && <pre className="agent-command-output">{visibleCommandOutput}</pre>}
                          {resultDetail && <p className="agent-action-result">{resultDetail}</p>}
                        </>
                      )}
                      {action.kind === 'file_changes' && resultDetail && (
                        <p className="agent-action-result">{resultDetail}</p>
                      )}
                      <div className="agent-actions agent-action-controls">
                        {action.status === 'PROPOSED' && (
                          <>
                            <button type="button" onClick={() => void rejectAction(action)} disabled={submitting}>
                              {action.kind === 'command' ? 'Deny' : 'Reject'}
                            </button>
                            {action.kind === 'file_changes' ? (
                              <button type="button" className="agent-submit" onClick={() => void applyFileAction(action)} disabled={submitting}>
                                Approve and apply
                              </button>
                            ) : (
                              <button type="button" className="agent-submit" title="Approve and run this command once" onClick={() => void runCommandAction(action)} disabled={submitting || !commandReview}>
                                Allow once
                              </button>
                            )}
                          </>
                        )}
                        {action.status === 'APPROVED' && action.kind === 'file_changes' && (
                          <button type="button" className="agent-submit" onClick={() => void applyFileAction(action)} disabled={submitting}>
                            Apply approved changes
                          </button>
                        )}
                        {action.status === 'APPROVED' && action.kind === 'command' && (
                          <button type="button" className="agent-submit" onClick={() => void runCommandAction(action)} disabled={submitting || !commandReview}>
                            Run approved command
                          </button>
                        )}
                        {action.status === 'RUNNING' && action.kind === 'command' && (
                          <button type="button" onClick={() => void cancelCommandAction(action)} disabled={submitting}>Cancel command</button>
                        )}
                      </div>
                    </article>
                  );
                })}
                {isActive && <div className="agent-running"><LoaderCircle size={14} />{task.status === 'queued' ? 'Queued…' : 'Working…'}</div>}
                {latestAttempt?.error_message && (
                  <div className="agent-attempt-error" role="alert">
                    <AlertCircle size={14} />
                    <span>{latestAttempt.error_message}</span>
                  </div>
                )}
              </div>
              <div className="agent-timeline">
                <div className="agent-section-heading">ACTIVITY <span>{events.length}</span></div>
                {events.slice(-30).map((event) => (
                  <div className="agent-event" key={event.id} title={eventDetails(event)}>
                    <CheckCircle2 size={12} />
                    <span>{eventLabel(event)}</span>
                    <time>{new Date(event.created_at).toLocaleTimeString()}</time>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
      <div className="agent-composer">
        {(errorMessage || notice) && (
          <div className={`agent-feedback ${errorMessage ? 'error' : ''}`} role={errorMessage ? 'alert' : 'status'}>
            {errorMessage || notice}
          </div>
        )}
        <textarea
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit(); } }}
          placeholder={!workspaceId ? 'Open a workspace to create tasks' : task ? 'Add context or send a follow-up…' : 'Describe a task to delegate…'}
          aria-label={task ? 'Continue agent task' : 'New agent task'}
          disabled={!workspaceId || !configured || submitting || isActive || task?.status === 'outcome_unknown'}
          rows={3}
        />
        <div className="agent-context-controls">
          <label className="agent-context-toggle">
            <input
              type="checkbox"
              checked={includeProjectContext}
              onChange={(event) => setIncludeProjectContext(event.target.checked)}
              disabled={!workspaceId || submitting}
            />
            Include bounded project context
          </label>
          <button type="button" className="agent-attach-file" onClick={() => void attachWorkspaceFile()} disabled={!workspaceId || submitting}>
            <FilePlus2 size={12} />Attach file
          </button>
        </div>
        {attachedFiles.length > 0 && (
          <div className="agent-attached-files" aria-label="Attached files">
            {attachedFiles.map((file) => (
              <button
                type="button"
                key={file.path}
                title={`Remove ${file.path}`}
                onClick={() => setAttachedFiles((previous) => previous.filter((item) => item.path !== file.path))}
                disabled={submitting}
              >
                {file.path} ×
              </button>
            ))}
          </div>
        )}
        <div className="agent-actions">
          {isActive && <button type="button" onClick={() => void cancelTask()} disabled={submitting}><Square size={13} />Cancel task</button>}
          {pendingAttempt && <button type="button" onClick={() => void resumePending()} disabled={submitting}>Resume safely</button>}
          {retryableAttempt && !isActive && task?.status !== 'outcome_unknown' && (
            <button type="button" onClick={() => void retryAttempt()} disabled={submitting}>Retry failed request</button>
          )}
          {retryableAttempt?.status === 'OUTCOME_UNKNOWN' && task?.status === 'outcome_unknown' && (
            <button type="button" onClick={() => void retryAttempt()} disabled={submitting}>Review and retry…</button>
          )}
          <button type="button" className="agent-submit" onClick={submit} disabled={
            !prompt.trim() || !configured || submitting || isActive || task?.status === 'outcome_unknown' ||
            (task ? !canContinue : !workspaceId)
          }>
            {submitting ? <LoaderCircle size={13} /> : task ? <RefreshCw size={13} /> : <Plus size={13} />}
            {submitting ? 'Sending…' : task ? 'Continue task' : 'Create task'}
          </button>
        </div>
        <p className="agent-policy">Every proposed file change and exact command requires your approval. Approval applies only to that action; no workspace-wide trust is granted.</p>
      </div>
    </div>
  );
};
