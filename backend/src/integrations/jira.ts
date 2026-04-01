import axios, { AxiosInstance } from 'axios';
import { config } from '../config';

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
  linkedIssues: JiraLinkedIssue[];
  customFields?: Record<string, unknown>;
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

export interface JiraLinkedIssue {
  id: string;
  key: string;
  summary: string;
  status: string;
  linkType: string;
}

export interface CreateSubtaskInput {
  parentKey: string;
  summary: string;
  description: string;
  labels?: string[];
  priority?: string;
}

let jiraClient: AxiosInstance | null = null;

function getJiraClient(): AxiosInstance {
  if (!jiraClient) {
    const token = Buffer.from(
      `${config.jira.userEmail}:${config.jira.apiToken}`
    ).toString('base64');

    jiraClient = axios.create({
      baseURL: `${config.jira.baseUrl}/rest/api/3`,
      headers: {
        Authorization: `Basic ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      timeout: 15000,
    });

    jiraClient.interceptors.response.use(
      (res) => res,
      (err) => {
        const msg = err.response?.data?.errorMessages?.join(', ') || err.message;
        console.error('[Jira] API error:', msg);
        return Promise.reject(new Error(`Jira API error: ${msg}`));
      }
    );
  }
  return jiraClient;
}

export async function getAIManagedTickets(): Promise<JiraTicket[]> {
  const client = getJiraClient();
  const jql = `project = "${config.jira.projectKey}" AND labels = "${config.jira.aiLabel}" AND status != Done ORDER BY updated DESC`;

  const response = await client.get('/search', {
    params: {
      jql,
      maxResults: 50,
      fields:
        'summary,description,status,priority,assignee,reporter,labels,issuetype,created,updated,subtasks,comment,issuelinks',
    },
  });

  return response.data.issues.map(mapJiraIssue);
}

export async function getTicket(ticketKey: string): Promise<JiraTicket> {
  const client = getJiraClient();
  const response = await client.get(`/issue/${ticketKey}`, {
    params: {
      fields:
        'summary,description,status,priority,assignee,reporter,labels,issuetype,created,updated,subtasks,comment,issuelinks',
    },
  });
  return mapJiraIssue(response.data);
}

export async function getTicketComments(ticketKey: string): Promise<JiraComment[]> {
  const client = getJiraClient();
  const response = await client.get(`/issue/${ticketKey}/comment`, {
    params: { maxResults: 50, orderBy: '-created' },
  });
  return response.data.comments.map((c: unknown) => {
    const comment = c as Record<string, unknown>;
    const author = comment.author as Record<string, unknown>;
    const body = comment.body as Record<string, unknown>;
    return {
      id: comment.id as string,
      author: (author?.displayName as string) || 'Unknown',
      body: extractTextFromADF(body),
      created: comment.created as string,
    };
  });
}

export async function createSubtask(input: CreateSubtaskInput): Promise<JiraSubtask> {
  const client = getJiraClient();

  // Get parent issue type id first to find subtask type
  const metaResponse = await client.get(
    `/issue/createmeta?projectKeys=${config.jira.projectKey}&issuetypeNames=Subtask&expand=projects.issuetypes.fields`
  );

  const projects = metaResponse.data.projects;
  const issueTypeId =
    projects?.[0]?.issuetypes?.[0]?.id || '5'; // fallback to common subtask type id

  const response = await client.post('/issue', {
    fields: {
      project: { key: config.jira.projectKey },
      parent: { key: input.parentKey },
      issuetype: { id: issueTypeId },
      summary: input.summary,
      description: {
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: input.description }],
          },
        ],
      },
      labels: input.labels || [config.jira.subtaskLabel],
      priority: { name: input.priority || 'Medium' },
    },
  });

  return {
    id: response.data.id,
    key: response.data.key,
    summary: input.summary,
    status: 'To Do',
    issueType: 'Subtask',
  };
}

export async function addComment(ticketKey: string, body: string): Promise<void> {
  const client = getJiraClient();
  await client.post(`/issue/${ticketKey}/comment`, {
    body: {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: body }],
        },
      ],
    },
  });
}

export async function transitionTicket(ticketKey: string, statusName: string): Promise<void> {
  const client = getJiraClient();

  // Get available transitions
  const transResponse = await client.get(`/issue/${ticketKey}/transitions`);
  const transitions = transResponse.data.transitions;
  const transition = transitions.find(
    (t: { name: string }) => t.name.toLowerCase() === statusName.toLowerCase()
  );

  if (!transition) {
    const available = transitions.map((t: { name: string }) => t.name).join(', ');
    throw new Error(`Transition "${statusName}" not found. Available: ${available}`);
  }

  await client.post(`/issue/${ticketKey}/transitions`, {
    transition: { id: transition.id },
  });
}

export async function updateTicketField(
  ticketKey: string,
  fields: Record<string, unknown>
): Promise<void> {
  const client = getJiraClient();
  await client.put(`/issue/${ticketKey}`, { fields });
}

function mapJiraIssue(issue: unknown): JiraTicket {
  const i = issue as Record<string, unknown>;
  const fields = i.fields as Record<string, unknown>;
  const status = fields.status as Record<string, unknown>;
  const priority = fields.priority as Record<string, unknown>;
  const assignee = fields.assignee as Record<string, unknown> | null;
  const reporter = fields.reporter as Record<string, unknown>;
  const issuetype = fields.issuetype as Record<string, unknown>;

  return {
    id: i.id as string,
    key: i.key as string,
    summary: fields.summary as string,
    description: extractTextFromADF(fields.description as Record<string, unknown>),
    status: (status?.name as string) || 'Unknown',
    priority: (priority?.name as string) || 'Medium',
    assignee: (assignee?.displayName as string) || null,
    reporter: (reporter?.displayName as string) || 'Unknown',
    labels: (fields.labels as string[]) || [],
    issueType: (issuetype?.name as string) || 'Story',
    created: fields.created as string,
    updated: fields.updated as string,
    subtasks: mapSubtasks(fields.subtasks as unknown[]),
    comments: mapComments(fields.comment as Record<string, unknown>),
    linkedIssues: mapLinkedIssues(fields.issuelinks as unknown[]),
  };
}

function mapSubtasks(subtasks: unknown[] = []): JiraSubtask[] {
  return subtasks.map((s: unknown) => {
    const subtask = s as Record<string, unknown>;
    const fields = subtask.fields as Record<string, unknown>;
    const status = fields.status as Record<string, unknown>;
    const issuetype = fields.issuetype as Record<string, unknown>;
    return {
      id: subtask.id as string,
      key: subtask.key as string,
      summary: fields.summary as string,
      status: (status?.name as string) || 'Unknown',
      issueType: (issuetype?.name as string) || 'Subtask',
    };
  });
}

function mapComments(commentField: Record<string, unknown> = {}): JiraComment[] {
  const comments = (commentField.comments as unknown[]) || [];
  return comments.slice(-10).map((c: unknown) => {
    const comment = c as Record<string, unknown>;
    const author = comment.author as Record<string, unknown>;
    return {
      id: comment.id as string,
      author: (author?.displayName as string) || 'Unknown',
      body: extractTextFromADF(comment.body as Record<string, unknown>),
      created: comment.created as string,
    };
  });
}

function mapLinkedIssues(links: unknown[] = []): JiraLinkedIssue[] {
  return links.map((l: unknown) => {
    const link = l as Record<string, unknown>;
    const type = link.type as Record<string, unknown>;
    const outwardIssue = link.outwardIssue as Record<string, unknown> | undefined;
    const inwardIssue = link.inwardIssue as Record<string, unknown> | undefined;
    const linkedIssue = outwardIssue || inwardIssue;
    const linkedFields = linkedIssue?.fields as Record<string, unknown> | undefined;
    const linkedStatus = linkedFields?.status as Record<string, unknown> | undefined;
    return {
      id: (linkedIssue?.id as string) || '',
      key: (linkedIssue?.key as string) || '',
      summary: (linkedFields?.summary as string) || '',
      status: (linkedStatus?.name as string) || 'Unknown',
      linkType: (type?.name as string) || '',
    };
  });
}

function extractTextFromADF(node: Record<string, unknown> | null | undefined): string {
  if (!node) return '';
  if (typeof node === 'string') return node;

  const content = node.content as Record<string, unknown>[] | undefined;
  if (!content) {
    return (node.text as string) || '';
  }

  return content
    .map((child) => extractTextFromADF(child as Record<string, unknown>))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
