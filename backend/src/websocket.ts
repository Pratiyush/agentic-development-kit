import { WebSocketServer, WebSocket } from 'ws';
import { Server } from 'http';

export type WSEventType =
  | 'workflow:start'
  | 'workflow:step'
  | 'workflow:complete'
  | 'workflow:error'
  | 'agent:log'
  | 'ticket:update'
  | 'pipeline:update'
  | 'ping';

export interface WSMessage {
  type: WSEventType;
  payload: unknown;
  timestamp: string;
}

export interface WorkflowStepPayload {
  runId: string;
  step: string;
  status: 'running' | 'complete' | 'error';
  message: string;
  ticketId?: string;
  data?: unknown;
}

export interface AgentLogPayload {
  agent: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  ticketId?: string;
  data?: unknown;
}

let wss: WebSocketServer | null = null;
const clients = new Set<WebSocket>();

export function initWebSocket(server: Server): WebSocketServer {
  wss = new WebSocketServer({ server, path: '/' });

  wss.on('connection', (ws: WebSocket) => {
    clients.add(ws);
    console.log(`[WS] Client connected. Total clients: ${clients.size}`);

    // Send a welcome message
    send(ws, {
      type: 'ping',
      payload: { message: 'Connected to Agentic Dev Kit WebSocket' },
      timestamp: new Date().toISOString(),
    });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'ping') {
          send(ws, { type: 'ping', payload: { message: 'pong' }, timestamp: new Date().toISOString() });
        }
      } catch {
        // ignore malformed messages
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      console.log(`[WS] Client disconnected. Total clients: ${clients.size}`);
    });

    ws.on('error', (err) => {
      console.error('[WS] Client error:', err.message);
      clients.delete(ws);
    });
  });

  console.log('[WS] WebSocket server initialized');
  return wss;
}

function send(ws: WebSocket, message: WSMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

export function broadcast(type: WSEventType, payload: unknown): void {
  if (!wss) return;
  const message: WSMessage = {
    type,
    payload,
    timestamp: new Date().toISOString(),
  };
  const data = JSON.stringify(message);
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

export function emitWorkflowStart(runId: string, ticketCount: number): void {
  broadcast('workflow:start', { runId, ticketCount, startedAt: new Date().toISOString() });
}

export function emitWorkflowStep(payload: WorkflowStepPayload): void {
  broadcast('workflow:step', payload);
}

export function emitWorkflowComplete(runId: string, summary: unknown): void {
  broadcast('workflow:complete', { runId, summary, completedAt: new Date().toISOString() });
}

export function emitWorkflowError(runId: string, error: string, ticketId?: string): void {
  broadcast('workflow:error', { runId, error, ticketId, timestamp: new Date().toISOString() });
}

export function emitAgentLog(payload: AgentLogPayload): void {
  broadcast('agent:log', payload);
}

export function emitTicketUpdate(ticketId: string, status: string, data?: unknown): void {
  broadcast('ticket:update', { ticketId, status, data, timestamp: new Date().toISOString() });
}

export function emitPipelineUpdate(pipelineId: number, status: string, data?: unknown): void {
  broadcast('pipeline:update', { pipelineId, status, data, timestamp: new Date().toISOString() });
}

export function getClientCount(): number {
  return clients.size;
}
