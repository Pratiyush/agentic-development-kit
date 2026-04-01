const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_URL}${path}`;
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new ApiError(res.status, body.error || res.statusText);
  }

  return res.json() as Promise<T>;
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Pipeline {
  id: number;
  status: string;
  ref: string;
  sha: string;
  web_url: string;
  created_at: string;
  updated_at: string;
  duration: number | null;
  finished_at: string | null;
  coverage: string | null;
  source: string;
}

export interface PipelineJob {
  id: number;
  name: string;
  stage: string;
  status: string;
  web_url: string;
  duration: number | null;
  finished_at: string | null;
}

export interface JiraTicket {
  id: string;
  key: string;
  summary: string;
  description: string | null;
  status: string;
  priority: string;
  assignee: string | null;
  reporter: string;
  labels: string[];
  issueType: string;
  created: string;
  updated: string;
  subtasks: JiraSubtask[];
  comments: JiraComment[];
}

export interface JiraSubtask {
  id: string;
  key: string;
  summary: string;
  status: string;
  issueType: string;
}

export interface JiraComment {
  id: string;
  author: string;
  body: string;
  created: string;
}

export interface WorkflowStatus {
  status: 'idle' | 'running' | 'stopping';
  currentRunId: string | null;
  currentRun: WorkflowRun | null;
  timestamp: string;
}

export interface WorkflowRun {
  id: string;
  startedAt: string;
  completedAt?: string;
  status: 'running' | 'completed' | 'failed' | 'stopped';
  ticketsProcessed: number;
  ticketsSucceeded: number;
  ticketsFailed: number;
  results: TicketResult[];
  error?: string;
}

export interface TicketResult {
  ticketKey: string;
  success: boolean;
  mrUrl?: string;
  error?: string;
  subtasksCreated?: number;
  filesGenerated?: number;
  reviewScore?: number;
}

export interface AgentStatus {
  name: string;
  status: 'idle' | 'running' | 'error';
  lastActivity?: string;
  description: string;
}

export interface AgentsStatusResponse {
  workflowStatus: string;
  currentRunId: string | null;
  agents: AgentStatus[];
  wsClients: number;
}

export interface AgentLog {
  level: string;
  message: string;
  timestamp: string;
  ticketId?: string;
}

// ─── API Functions ─────────────────────────────────────────────────────────

// GitLab
export const getPipelines = (limit = 20) =>
  request<{ pipelines: Pipeline[]; total: number }>(`/api/gitlab/pipelines?limit=${limit}`);

export const getPipeline = (id: number) =>
  request<Pipeline>(`/api/gitlab/pipelines/${id}`);

export const getPipelineJobs = (id: number) =>
  request<{ jobs: PipelineJob[] }>(`/api/gitlab/pipelines/${id}/jobs`);

export const retryPipeline = (id: number) =>
  request<{ message: string; pipeline: Pipeline }>(`/api/gitlab/pipelines/${id}/retry`, {
    method: 'POST',
  });

export const cancelPipeline = (id: number) =>
  request<{ message: string; pipeline: Pipeline }>(`/api/gitlab/pipelines/${id}/cancel`, {
    method: 'POST',
  });

export const getMRs = (state = 'opened') =>
  request<{ mergeRequests: unknown[]; total: number }>(`/api/gitlab/mrs?state=${state}`);

// Jira
export const getTickets = () =>
  request<{ tickets: JiraTicket[]; total: number }>('/api/jira/tickets');

export const getTicket = (key: string) =>
  request<JiraTicket>(`/api/jira/tickets/${key}`);

export const getTicketSubtasks = (key: string) =>
  request<{ subtasks: JiraSubtask[]; total: number }>(`/api/jira/tickets/${key}/subtasks`);

// Workflow
export const getWorkflowStatus = () =>
  request<WorkflowStatus>('/api/workflow/status');

export const startWorkflow = () =>
  request<{ message: string; runId: string; startedAt: string }>('/api/workflow/start', {
    method: 'POST',
  });

export const stopWorkflow = () =>
  request<{ message: string }>('/api/workflow/stop', { method: 'POST' });

export const getWorkflowHistory = () =>
  request<{ runs: WorkflowRun[]; total: number }>('/api/workflow/history');

// Agents
export const getAgentsStatus = () =>
  request<AgentsStatusResponse>('/api/agents/status');

export const getAgentLogs = (name: string, limit = 100) =>
  request<{ agent: string; logs: AgentLog[]; total: number }>(
    `/api/agents/${name}/logs?limit=${limit}`
  );

export const getHealth = () =>
  request<{ status: string; services: unknown }>('/api/agents/health');
