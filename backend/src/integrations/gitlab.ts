import axios, { AxiosInstance } from 'axios';
import { config } from '../config';

export interface GitLabPipeline {
  id: number;
  status: 'created' | 'waiting_for_resource' | 'preparing' | 'pending' | 'running' | 'success' | 'failed' | 'canceled' | 'skipped' | 'manual' | 'scheduled';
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

export interface GitLabJob {
  id: number;
  name: string;
  stage: string;
  status: string;
  web_url: string;
  duration: number | null;
  finished_at: string | null;
  failure_reason?: string;
}

export interface GitLabMR {
  id: number;
  iid: number;
  title: string;
  description: string;
  state: string;
  web_url: string;
  source_branch: string;
  target_branch: string;
  sha: string;
  created_at: string;
  author: { name: string; username: string };
}

export interface CreateMRInput {
  sourceBranch: string;
  targetBranch: string;
  title: string;
  description: string;
  labels?: string[];
  assigneeIds?: number[];
  removeSourceBranch?: boolean;
}

export interface CreateBranchInput {
  branchName: string;
  ref: string;
}

export interface CommitAction {
  action: 'create' | 'delete' | 'move' | 'update' | 'chmod';
  filePath: string;
  content?: string;
  previousPath?: string;
  encoding?: 'text' | 'base64';
}

let gitlabClient: AxiosInstance | null = null;

function getGitLabClient(): AxiosInstance {
  if (!gitlabClient) {
    gitlabClient = axios.create({
      baseURL: `${config.gitlab.url}/api/v4`,
      headers: {
        'PRIVATE-TOKEN': config.gitlab.token,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    });

    gitlabClient.interceptors.response.use(
      (res) => res,
      (err) => {
        const msg = err.response?.data?.message || err.response?.data?.error || err.message;
        console.error('[GitLab] API error:', msg);
        return Promise.reject(new Error(`GitLab API error: ${msg}`));
      }
    );
  }
  return gitlabClient;
}

const projectPath = () => `projects/${encodeURIComponent(config.gitlab.projectId)}`;

export async function listPipelines(limit = 20): Promise<GitLabPipeline[]> {
  const client = getGitLabClient();
  const response = await client.get(`/${projectPath()}/pipelines`, {
    params: { per_page: limit, sort: 'desc', order_by: 'id' },
  });
  return response.data;
}

export async function getPipeline(pipelineId: number): Promise<GitLabPipeline> {
  const client = getGitLabClient();
  const response = await client.get(`/${projectPath()}/pipelines/${pipelineId}`);
  return response.data;
}

export async function getPipelineJobs(pipelineId: number): Promise<GitLabJob[]> {
  const client = getGitLabClient();
  const response = await client.get(`/${projectPath()}/pipelines/${pipelineId}/jobs`, {
    params: { per_page: 100 },
  });
  return response.data;
}

export async function retryPipeline(pipelineId: number): Promise<GitLabPipeline> {
  const client = getGitLabClient();
  const response = await client.post(`/${projectPath()}/pipelines/${pipelineId}/retry`);
  return response.data;
}

export async function cancelPipeline(pipelineId: number): Promise<GitLabPipeline> {
  const client = getGitLabClient();
  const response = await client.post(`/${projectPath()}/pipelines/${pipelineId}/cancel`);
  return response.data;
}

export async function createBranch(input: CreateBranchInput): Promise<void> {
  const client = getGitLabClient();
  await client.post(`/${projectPath()}/repository/branches`, {
    branch: input.branchName,
    ref: input.ref,
  });
}

export async function branchExists(branchName: string): Promise<boolean> {
  const client = getGitLabClient();
  try {
    await client.get(
      `/${projectPath()}/repository/branches/${encodeURIComponent(branchName)}`
    );
    return true;
  } catch {
    return false;
  }
}

export async function commitFiles(
  branch: string,
  commitMessage: string,
  actions: CommitAction[]
): Promise<{ id: string; short_id: string; title: string }> {
  const client = getGitLabClient();
  const response = await client.post(`/${projectPath()}/repository/commits`, {
    branch,
    commit_message: commitMessage,
    actions,
  });
  return response.data;
}

export async function createMR(input: CreateMRInput): Promise<GitLabMR> {
  const client = getGitLabClient();
  const response = await client.post(`/${projectPath()}/merge_requests`, {
    source_branch: input.sourceBranch,
    target_branch: input.targetBranch || config.gitlab.defaultBranch,
    title: input.title,
    description: input.description,
    labels: input.labels?.join(','),
    assignee_ids: input.assigneeIds,
    remove_source_branch: input.removeSourceBranch ?? true,
    squash: false,
  });
  return response.data;
}

export async function getMRs(state: 'opened' | 'closed' | 'merged' | 'all' = 'opened'): Promise<GitLabMR[]> {
  const client = getGitLabClient();
  const response = await client.get(`/${projectPath()}/merge_requests`, {
    params: { state, per_page: 50, sort: 'desc', order_by: 'created_at' },
  });
  return response.data;
}

export async function getFileContent(
  filePath: string,
  ref = config.gitlab.defaultBranch
): Promise<string> {
  const client = getGitLabClient();
  const response = await client.get(
    `/${projectPath()}/repository/files/${encodeURIComponent(filePath)}/raw`,
    { params: { ref } }
  );
  return response.data;
}

export async function getProject(): Promise<{ id: number; name: string; web_url: string; default_branch: string }> {
  const client = getGitLabClient();
  const response = await client.get(`/${projectPath()}`);
  return response.data;
}
