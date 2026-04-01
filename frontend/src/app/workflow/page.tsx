'use client';

import { Play, Square, Activity, Bot, RefreshCw, Trash2, Wifi, WifiOff } from 'lucide-react';
import {
  useWorkflowStatus,
  useWorkflowHistory,
  useAgentsStatus,
  useWorkflowActions,
  useWebSocket,
} from '@/hooks/useWorkflow';
import { WorkflowTimeline } from '@/components/WorkflowTimeline';
import { AgentLog } from '@/components/AgentLog';
import { StatusBadge } from '@/components/StatusBadge';
import { formatDistanceToNow } from 'date-fns';
import { clsx } from 'clsx';
import { WorkflowRun } from '@/lib/api';

export default function WorkflowPage() {
  const { status: workflowStatus, refresh: refreshStatus } = useWorkflowStatus();
  const { runs, refresh: refreshHistory } = useWorkflowHistory();
  const { agentsStatus } = useAgentsStatus();
  const { start, stop, isStarting, isStopping, actionError, clearError } = useWorkflowActions();
  const { connected, steps, agentLogs, clearLogs } = useWebSocket();

  const isRunning = workflowStatus?.status === 'running';
  const isStopping_ = workflowStatus?.status === 'stopping';
  const canStart = !isRunning && !isStopping_;
  const canStop = isRunning;

  const handleStart = async () => {
    clearError();
    await start();
    refreshStatus();
  };

  const handleStop = async () => {
    clearError();
    await stop();
    refreshStatus();
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Activity className="w-6 h-6 text-gray-400" />
            Workflow
          </h1>
          <p className="text-gray-400 text-sm mt-0.5">
            Agentic development workflow control and monitoring
          </p>
        </div>

        {/* WebSocket connection indicator */}
        <div className="flex items-center gap-1.5 text-xs text-gray-500">
          {connected ? (
            <Wifi className="w-3.5 h-3.5 text-green-400" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-red-400" />
          )}
          {connected ? 'Live' : 'Disconnected'}
        </div>
      </div>

      {/* Controls */}
      <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-4 mb-6">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={handleStart}
            disabled={!canStart || isStarting}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              canStart
                ? 'bg-green-500 hover:bg-green-600 text-white shadow-lg shadow-green-500/20'
                : 'bg-white/5 text-gray-500 cursor-not-allowed'
            )}
          >
            {isStarting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            {isStarting ? 'Starting...' : 'Start Workflow'}
          </button>

          <button
            onClick={handleStop}
            disabled={!canStop || isStopping}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              canStop
                ? 'bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30'
                : 'bg-white/5 text-gray-500 cursor-not-allowed border border-transparent'
            )}
          >
            <Square className="w-4 h-4" />
            {isStopping ? 'Stopping...' : 'Stop'}
          </button>

          <div className="flex-1" />

          {workflowStatus && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">Status:</span>
              <StatusBadge status={workflowStatus.status} />
            </div>
          )}
        </div>

        {actionError && (
          <div className="mt-3 p-2 bg-red-500/10 border border-red-500/20 rounded text-red-400 text-sm">
            {actionError}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Main area: timeline + logs */}
        <div className="xl:col-span-2 space-y-6">
          {/* Live timeline */}
          <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-gray-400" />
                Live Progress
              </h2>
              <button
                onClick={() => { clearLogs(); }}
                className="text-xs text-gray-500 hover:text-gray-300 flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            </div>
            <WorkflowTimeline
              steps={steps}
              currentTicket={workflowStatus?.currentRun ? undefined : undefined}
            />
          </div>

          {/* Agent log */}
          <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-4">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
              <Bot className="w-4 h-4 text-gray-400" />
              Agent Log
              <span className="text-xs text-gray-600 ml-auto font-normal">{agentLogs.length} entries</span>
            </h2>
            <AgentLog logs={agentLogs.slice(-200)} maxHeight="350px" showAgent={true} autoScroll={true} />
          </div>
        </div>

        {/* Right sidebar: agents + history */}
        <div className="space-y-6">
          {/* Agent statuses */}
          {agentsStatus && (
            <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-4">
              <h2 className="text-sm font-semibold text-white mb-3">Agents</h2>
              <div className="space-y-2">
                {agentsStatus.agents.map((agent) => (
                  <div
                    key={agent.name}
                    className="flex items-start gap-2.5 py-2 border-b border-white/5 last:border-0"
                  >
                    <div
                      className={clsx(
                        'w-2 h-2 rounded-full mt-1.5 flex-shrink-0',
                        agent.status === 'running' ? 'bg-blue-400 animate-pulse' : 'bg-gray-600'
                      )}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-gray-300">{agent.name}</div>
                      <div className="text-xs text-gray-600 truncate">{agent.description}</div>
                      {agent.lastActivity && (
                        <div className="text-xs text-gray-600 mt-0.5">
                          {formatDistanceToNow(new Date(agent.lastActivity), { addSuffix: true })}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Run history */}
          <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-white">Run History</h2>
              <button
                onClick={() => refreshHistory()}
                className="text-xs text-gray-500 hover:text-gray-300"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
            {runs.length === 0 ? (
              <p className="text-xs text-gray-600">No runs yet</p>
            ) : (
              <div className="space-y-2">
                {runs.slice(0, 8).map((run: WorkflowRun) => (
                  <RunHistoryItem key={run.id} run={run} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function RunHistoryItem({ run }: { run: WorkflowRun }) {
  return (
    <div className="flex items-start gap-2 p-2 rounded bg-white/5">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <StatusBadge status={run.status} size="sm" />
          <span className="text-xs text-gray-600 font-mono">
            {run.id.substring(0, 8)}
          </span>
        </div>
        <div className="text-xs text-gray-500 mt-1">
          {run.ticketsSucceeded}/{run.ticketsProcessed} tickets ok
          {run.ticketsFailed > 0 && (
            <span className="text-red-400 ml-1">• {run.ticketsFailed} failed</span>
          )}
        </div>
        <div className="text-xs text-gray-600 mt-0.5">
          {formatDistanceToNow(new Date(run.startedAt), { addSuffix: true })}
        </div>
      </div>
    </div>
  );
}
