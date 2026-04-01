import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const configSchema = z.object({
  // Server
  PORT: z.string().default('3001'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.string().default('info'),

  // OpenAI
  OPENAI_API_KEY: z.string().min(1, 'OPENAI_API_KEY is required'),
  OPENAI_MODEL: z.string().default('gpt-4o'),
  OPENAI_MAX_TOKENS: z.string().default('4096'),
  OPENAI_TEMPERATURE: z.string().default('0.2'),

  // GitLab
  GITLAB_URL: z.string().default('https://gitlab.com'),
  GITLAB_TOKEN: z.string().min(1, 'GITLAB_TOKEN is required'),
  GITLAB_PROJECT_ID: z.string().min(1, 'GITLAB_PROJECT_ID is required'),
  GITLAB_DEFAULT_BRANCH: z.string().default('main'),
  GITLAB_BRANCH_PREFIX: z.string().default('ai/'),

  // Jira
  JIRA_BASE_URL: z.string().min(1, 'JIRA_BASE_URL is required'),
  JIRA_USER_EMAIL: z.string().min(1, 'JIRA_USER_EMAIL is required'),
  JIRA_API_TOKEN: z.string().min(1, 'JIRA_API_TOKEN is required'),
  JIRA_PROJECT_KEY: z.string().default('PROJ'),
  JIRA_AI_LABEL: z.string().default('ai-managed'),
  JIRA_SUBTASK_LABEL: z.string().default('ai-managed-subtask'),
  JIRA_POLL_INTERVAL: z.string().default('60'),

  // Confluence
  CONFLUENCE_BASE_URL: z.string().optional(),
  CONFLUENCE_USER_EMAIL: z.string().optional(),
  CONFLUENCE_API_TOKEN: z.string().optional(),
  CONFLUENCE_SPACE_KEY: z.string().default('TECH'),

  // Elasticsearch
  ELASTICSEARCH_URL: z.string().default('http://localhost:9200'),
  ELASTICSEARCH_USERNAME: z.string().default('elastic'),
  ELASTICSEARCH_PASSWORD: z.string().default('changeme'),
  ELASTICSEARCH_CODE_INDEX: z.string().default('codebase'),
  ELASTICSEARCH_LOGS_INDEX: z.string().default('app-logs'),

  // PostgreSQL
  DATABASE_URL: z.string().default('postgresql://postgres:postgres@localhost:5432/agentdev'),
  DB_POOL_MIN: z.string().default('2'),
  DB_POOL_MAX: z.string().default('10'),

  // Workflow
  WORKFLOW_MAX_TICKETS_PER_CYCLE: z.string().default('5'),
  WORKFLOW_MAX_RETRIES: z.string().default('3'),
  WORKFLOW_CODE_GEN_TIMEOUT: z.string().default('120000'),
  WORKFLOW_AUTO_CREATE_MR: z.string().default('true'),
  WORKFLOW_AUTO_CREATE_SUBTASKS: z.string().default('true'),
});

const parsed = configSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  console.error(parsed.error.format());
  // Don't exit in development - allow partial config
  if (process.env.NODE_ENV === 'production') {
    process.exit(1);
  }
}

const env = parsed.success ? parsed.data : (process.env as any);

export const config = {
  server: {
    port: parseInt(env.PORT || '3001', 10),
    nodeEnv: env.NODE_ENV || 'development',
    logLevel: env.LOG_LEVEL || 'info',
    isDev: (env.NODE_ENV || 'development') === 'development',
  },
  openai: {
    apiKey: env.OPENAI_API_KEY || '',
    model: env.OPENAI_MODEL || 'gpt-4o',
    maxTokens: parseInt(env.OPENAI_MAX_TOKENS || '4096', 10),
    temperature: parseFloat(env.OPENAI_TEMPERATURE || '0.2'),
  },
  gitlab: {
    url: env.GITLAB_URL || 'https://gitlab.com',
    token: env.GITLAB_TOKEN || '',
    projectId: env.GITLAB_PROJECT_ID || '',
    defaultBranch: env.GITLAB_DEFAULT_BRANCH || 'main',
    branchPrefix: env.GITLAB_BRANCH_PREFIX || 'ai/',
  },
  jira: {
    baseUrl: env.JIRA_BASE_URL || '',
    userEmail: env.JIRA_USER_EMAIL || '',
    apiToken: env.JIRA_API_TOKEN || '',
    projectKey: env.JIRA_PROJECT_KEY || 'PROJ',
    aiLabel: env.JIRA_AI_LABEL || 'ai-managed',
    subtaskLabel: env.JIRA_SUBTASK_LABEL || 'ai-managed-subtask',
    pollInterval: parseInt(env.JIRA_POLL_INTERVAL || '60', 10),
  },
  confluence: {
    baseUrl: env.CONFLUENCE_BASE_URL || '',
    userEmail: env.CONFLUENCE_USER_EMAIL || '',
    apiToken: env.CONFLUENCE_API_TOKEN || '',
    spaceKey: env.CONFLUENCE_SPACE_KEY || 'TECH',
  },
  elasticsearch: {
    url: env.ELASTICSEARCH_URL || 'http://localhost:9200',
    username: env.ELASTICSEARCH_USERNAME || 'elastic',
    password: env.ELASTICSEARCH_PASSWORD || 'changeme',
    codeIndex: env.ELASTICSEARCH_CODE_INDEX || 'codebase',
    logsIndex: env.ELASTICSEARCH_LOGS_INDEX || 'app-logs',
  },
  database: {
    url: env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/agentdev',
    poolMin: parseInt(env.DB_POOL_MIN || '2', 10),
    poolMax: parseInt(env.DB_POOL_MAX || '10', 10),
  },
  workflow: {
    maxTicketsPerCycle: parseInt(env.WORKFLOW_MAX_TICKETS_PER_CYCLE || '5', 10),
    maxRetries: parseInt(env.WORKFLOW_MAX_RETRIES || '3', 10),
    codeGenTimeout: parseInt(env.WORKFLOW_CODE_GEN_TIMEOUT || '120000', 10),
    autoCreateMr: (env.WORKFLOW_AUTO_CREATE_MR || 'true') === 'true',
    autoCreateSubtasks: (env.WORKFLOW_AUTO_CREATE_SUBTASKS || 'true') === 'true',
  },
};

export type Config = typeof config;
