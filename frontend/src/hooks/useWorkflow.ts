'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import useSWR from 'swr';
import {
  getWorkflowStatus,
  getWorkflowHistory,
  getAgentsStatus,
  startWorkflow,
  stopWorkflow,
  WorkflowStatus,
  WorkflowRun,
  AgentLog,
} from '@/lib/api';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001';

export interface WSEvent {
  type: string;
  payload: unknown;
  timestamp: string;
}

export interface WorkflowStep {
  runId: string;
  step: string;
  status: 'running' | 'complete' | 'error';
  message: string;
  ticketId?: string;
  data?: unknown;
  timestamp: string;
}

export function useWorkflowStatus() {
  const { data, error, isLoading, mutate } = useSWR(
    'workflow-status',
    () => getWorkflowStatus(),
    { refreshInterval: 3000 }
  );

  return {
    status: data,
    isLoading,
    error,
    refresh: mutate,
  };
}

export function useWorkflowHistory() {
  const { data, error, isLoading, mutate } = useSWR(
    'workflow-history',
    () => getWorkflowHistory(),
    { refreshInterval: 10000 }
  );

  return {
    runs: data?.runs ?? [],
    total: data?.total ?? 0,
    isLoading,
    error,
    refresh: mutate,
  };
}

export function useAgentsStatus() {
  const { data, error, isLoading, mutate } = useSWR(
    'agents-status',
    () => getAgentsStatus(),
    { refreshInterval: 5000 }
  );

  return {
    agentsStatus: data,
    isLoading,
    error,
    refresh: mutate,
  };
}

export function useWorkflowActions() {
  const [isStarting, setIsStarting] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleStart = useCallback(async () => {
    setIsStarting(true);
    setActionError(null);
    try {
      await startWorkflow();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setActionError(message);
    } finally {
      setIsStarting(false);
    }
  }, []);

  const handleStop = useCallback(async () => {
    setIsStopping(true);
    setActionError(null);
    try {
      await stopWorkflow();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setActionError(message);
    } finally {
      setIsStopping(false);
    }
  }, []);

  return {
    start: handleStart,
    stop: handleStop,
    isStarting,
    isStopping,
    actionError,
    clearError: () => setActionError(null),
  };
}

export function useWebSocket() {
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<WSEvent[]>([]);
  const [steps, setSteps] = useState<WorkflowStep[]>([]);
  const [agentLogs, setAgentLogs] = useState<Array<AgentLog & { agent: string }>>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      console.log('[WS] Connected');
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as WSEvent;

        setEvents((prev) => [...prev.slice(-200), msg]);

        if (msg.type === 'workflow:step') {
          const payload = msg.payload as WorkflowStep;
          setSteps((prev) => [
            ...prev,
            { ...payload, timestamp: msg.timestamp },
          ]);
        } else if (msg.type === 'agent:log') {
          const payload = msg.payload as AgentLog & { agent: string };
          setAgentLogs((prev) => [...prev.slice(-500), { ...payload, timestamp: msg.timestamp }]);
        } else if (msg.type === 'workflow:start') {
          // Clear previous steps on new run
          setSteps([]);
        }
      } catch {
        // ignore parse errors
      }
    };

    ws.onclose = () => {
      setConnected(false);
      console.log('[WS] Disconnected, reconnecting in 3s...');
      reconnectTimeoutRef.current = setTimeout(connect, 3000);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      wsRef.current?.close();
    };
  }, [connect]);

  return {
    connected,
    events,
    steps,
    agentLogs,
    clearLogs: () => {
      setEvents([]);
      setSteps([]);
      setAgentLogs([]);
    },
  };
}
