import cron from 'node-cron';
import { v4 as uuidv4 } from 'uuid';
import { getAIManagedTickets } from '../integrations/jira';
import { processTicket, TicketProcessingResult } from './ticketProcessor';
import { config } from '../config';
import {
  emitWorkflowStart,
  emitWorkflowComplete,
  emitWorkflowError,
  emitAgentLog,
} from '../websocket';

export type WorkflowStatus = 'idle' | 'running' | 'stopping';

export interface WorkflowRun {
  id: string;
  startedAt: string;
  completedAt?: string;
  status: 'running' | 'completed' | 'failed' | 'stopped';
  ticketsProcessed: number;
  ticketsSucceeded: number;
  ticketsFailed: number;
  results: TicketProcessingResult[];
  error?: string;
}

const runHistory: WorkflowRun[] = [];
let status: WorkflowStatus = 'idle';
let cronJob: ReturnType<typeof cron.schedule> | null = null;
let currentRunId: string | null = null;

export function getStatus(): WorkflowStatus {
  return status;
}

export function getCurrentRunId(): string | null {
  return currentRunId;
}

export function getRunHistory(): WorkflowRun[] {
  return [...runHistory].reverse(); // Most recent first
}

export function getRunById(runId: string): WorkflowRun | undefined {
  return runHistory.find((r) => r.id === runId);
}

export async function startWorkflowRun(): Promise<WorkflowRun> {
  if (status === 'running') {
    const existingRun = runHistory.find((r) => r.id === currentRunId);
    if (existingRun) {
      throw new Error(`Workflow already running (run ID: ${currentRunId})`);
    }
  }

  const runId = uuidv4();
  currentRunId = runId;
  status = 'running';

  const run: WorkflowRun = {
    id: runId,
    startedAt: new Date().toISOString(),
    status: 'running',
    ticketsProcessed: 0,
    ticketsSucceeded: 0,
    ticketsFailed: 0,
    results: [],
  };
  runHistory.push(run);

  // Run async - don't await so we can return immediately
  runWorkflowCycle(run).catch((err) => {
    console.error('[Engine] Unhandled workflow error:', err);
  });

  return run;
}

export async function stopWorkflow(): Promise<void> {
  if (status !== 'running') {
    throw new Error('No workflow is currently running');
  }
  status = 'stopping';
  emitAgentLog({
    agent: 'engine',
    level: 'info',
    message: 'Workflow stop requested',
  });
}

async function runWorkflowCycle(run: WorkflowRun): Promise<void> {
  console.log(`[Engine] Starting workflow run ${run.id}`);

  try {
    // Fetch ai-managed tickets
    emitAgentLog({
      agent: 'engine',
      level: 'info',
      message: 'Fetching ai-managed tickets from Jira',
    });

    const allTickets = await getAIManagedTickets();
    const tickets = allTickets.slice(0, config.workflow.maxTicketsPerCycle);

    console.log(`[Engine] Found ${allTickets.length} tickets, processing ${tickets.length}`);

    emitWorkflowStart(run.id, tickets.length);

    emitAgentLog({
      agent: 'engine',
      level: 'info',
      message: `Found ${tickets.length} ai-managed ticket(s) to process`,
    });

    // Process each ticket
    for (const ticket of tickets) {
      if (status === 'stopping') {
        emitAgentLog({
          agent: 'engine',
          level: 'info',
          message: 'Workflow stopped by user request',
        });
        break;
      }

      const result = await processTicket(ticket, run.id);
      run.results.push(result);
      run.ticketsProcessed++;

      if (result.success) {
        run.ticketsSucceeded++;
      } else {
        run.ticketsFailed++;
      }
    }

    // Complete the run
    run.completedAt = new Date().toISOString();
    run.status = status === 'stopping' ? 'stopped' : 'completed';

    const summary = {
      ticketsProcessed: run.ticketsProcessed,
      ticketsSucceeded: run.ticketsSucceeded,
      ticketsFailed: run.ticketsFailed,
      duration:
        Date.now() - new Date(run.startedAt).getTime(),
      results: run.results,
    };

    emitWorkflowComplete(run.id, summary);

    emitAgentLog({
      agent: 'engine',
      level: 'info',
      message:
        `Workflow run ${run.id} completed: ` +
        `${run.ticketsSucceeded} succeeded, ${run.ticketsFailed} failed`,
    });

    console.log(
      `[Engine] Workflow run ${run.id} complete: ` +
        `${run.ticketsSucceeded}/${run.ticketsProcessed} tickets succeeded`
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    run.status = 'failed';
    run.error = message;
    run.completedAt = new Date().toISOString();

    emitWorkflowError(run.id, message);

    emitAgentLog({
      agent: 'engine',
      level: 'error',
      message: `Workflow run ${run.id} failed: ${message}`,
    });

    console.error(`[Engine] Workflow run ${run.id} failed:`, message);
  } finally {
    status = 'idle';
    currentRunId = null;
  }
}

export function startPolling(): void {
  if (cronJob) {
    console.warn('[Engine] Polling already started');
    return;
  }

  const intervalSeconds = config.jira.pollInterval;

  console.log(
    `[Engine] Starting polling every ${intervalSeconds} seconds`
  );

  cronJob = cron.schedule(
    `0 */${Math.ceil(intervalSeconds / 60)} * * *`,
    async () => {
      if (status === 'idle') {
        console.log('[Engine] Cron triggered: starting workflow run');
        try {
          await startWorkflowRun();
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          console.error('[Engine] Cron run failed:', message);
        }
      } else {
        console.log(`[Engine] Cron triggered but workflow is ${status}, skipping`);
      }
    },
    { scheduled: true }
  );

  console.log('[Engine] Polling started');
}

export function stopPolling(): void {
  if (cronJob) {
    cronJob.stop();
    cronJob = null;
    console.log('[Engine] Polling stopped');
  }
}
