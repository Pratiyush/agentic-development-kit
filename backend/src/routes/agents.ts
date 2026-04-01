import { Router, Request, Response } from 'express';
import { getRunHistory, getStatus, getCurrentRunId } from '../workflow/engine';
import { getClientCount } from '../websocket';
import { testConnection as testDB } from '../integrations/database';
import { testConnection as testES } from '../integrations/elasticsearch';
import { isConfigured as isConfluenceConfigured } from '../integrations/confluence';

const router = Router();

export interface AgentStatus {
  name: string;
  status: 'idle' | 'running' | 'error';
  lastActivity?: string;
  description: string;
}

// In-memory agent state (resets on restart)
const agentLogs: Record<string, Array<{ level: string; message: string; timestamp: string; ticketId?: string }>> = {
  analyzer: [],
  taskCreator: [],
  coder: [],
  reviewer: [],
  mrPusher: [],
  engine: [],
};

export function recordAgentLog(
  agent: string,
  level: string,
  message: string,
  ticketId?: string
): void {
  if (!agentLogs[agent]) {
    agentLogs[agent] = [];
  }
  agentLogs[agent].push({
    level,
    message,
    timestamp: new Date().toISOString(),
    ticketId,
  });
  // Keep only last 500 logs per agent
  if (agentLogs[agent].length > 500) {
    agentLogs[agent].shift();
  }
}

// GET /api/agents/status
router.get('/status', (_req: Request, res: Response) => {
  const workflowStatus = getStatus();
  const currentRunId = getCurrentRunId();

  const agents: AgentStatus[] = [
    {
      name: 'analyzer',
      status: workflowStatus === 'running' ? 'running' : 'idle',
      description: 'Analyzes Jira tickets and determines complexity',
      lastActivity: getLastActivity('analyzer'),
    },
    {
      name: 'taskCreator',
      status: workflowStatus === 'running' ? 'running' : 'idle',
      description: 'Creates sub-tasks in Jira for complex tickets',
      lastActivity: getLastActivity('taskCreator'),
    },
    {
      name: 'coder',
      status: workflowStatus === 'running' ? 'running' : 'idle',
      description: 'Generates code using OpenAI GPT-4o and Codex CLI',
      lastActivity: getLastActivity('coder'),
    },
    {
      name: 'reviewer',
      status: workflowStatus === 'running' ? 'running' : 'idle',
      description: 'Reviews generated code for correctness and best practices',
      lastActivity: getLastActivity('reviewer'),
    },
    {
      name: 'mrPusher',
      status: workflowStatus === 'running' ? 'running' : 'idle',
      description: 'Creates GitLab branches and Merge Requests',
      lastActivity: getLastActivity('mrPusher'),
    },
  ];

  res.json({
    workflowStatus,
    currentRunId,
    agents,
    wsClients: getClientCount(),
  });
});

// GET /api/agents/:name/logs
router.get('/:name/logs', (req: Request, res: Response) => {
  const { name } = req.params;
  const limit = parseInt((req.query.limit as string) || '100', 10);
  const offset = parseInt((req.query.offset as string) || '0', 10);

  if (!agentLogs[name]) {
    res.status(404).json({ error: `Agent "${name}" not found` });
    return;
  }

  const allLogs = agentLogs[name];
  const logs = allLogs.slice(
    Math.max(0, allLogs.length - limit - offset),
    allLogs.length - offset
  );

  res.json({
    agent: name,
    logs: logs.reverse(), // Most recent first
    total: allLogs.length,
  });
});

// GET /api/agents/health
router.get('/health', async (_req: Request, res: Response) => {
  const [dbOk, esOk] = await Promise.allSettled([testDB(), testES()]);

  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {
      database: {
        connected: dbOk.status === 'fulfilled' ? dbOk.value : false,
        error: dbOk.status === 'rejected' ? (dbOk.reason as Error).message : undefined,
      },
      elasticsearch: {
        connected: esOk.status === 'fulfilled' ? esOk.value : false,
        error: esOk.status === 'rejected' ? (esOk.reason as Error).message : undefined,
      },
      confluence: {
        configured: isConfluenceConfigured(),
      },
    },
    workflow: {
      status: getStatus(),
      runsCompleted: getRunHistory().filter((r) => r.status === 'completed').length,
      runsFailed: getRunHistory().filter((r) => r.status === 'failed').length,
    },
  });
});

function getLastActivity(agent: string): string | undefined {
  const logs = agentLogs[agent];
  return logs.length > 0 ? logs[logs.length - 1].timestamp : undefined;
}

export default router;
