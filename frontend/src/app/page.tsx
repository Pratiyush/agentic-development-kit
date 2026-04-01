'use client';

import { Activity, GitBranch, Ticket, CheckCircle, XCircle, Clock, Bot, Zap } from 'lucide-react';
import { usePipelines } from '@/hooks/usePipelines';
import { useTickets } from '@/hooks/useTickets';
import { useWorkflowStatus, useWebSocket } from '@/hooks/useWorkflow';
import { StatusBadge } from '@/components/StatusBadge';
import { AgentLog } from '@/components/AgentLog';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const PIPELINE_STATUS_COLORS: Record<string, string> = {
  success: '#22c55e',
  failed: '#ef4444',
  running: '#3b82f6',
  pending: '#eab308',
  canceled: '#6b7280',
};

export default function DashboardPage() {
  const { pipelines, isLoading: pipelinesLoading } = usePipelines(10);
  const { tickets, isLoading: ticketsLoading } = useTickets();
  const { status: workflowStatus } = useWorkflowStatus();
  const { connected, agentLogs } = useWebSocket();

  // Pipeline stats
  const pipelineStats = pipelines.reduce(
    (acc: Record<string, number>, p) => {
      acc[p.status] = (acc[p.status] || 0) + 1;
      return acc;
    },
    {}
  );

  const pipelineChartData = Object.entries(pipelineStats).map(([status, count]) => ({
    status,
    count,
    fill: PIPELINE_STATUS_COLORS[status] || '#6b7280',
  }));

  // Ticket stats
  const ticketsByStatus = tickets.reduce((acc: Record<string, number>, t) => {
    acc[t.status] = (acc[t.status] || 0) + 1;
    return acc;
  }, {});

  const aiManagedCount = tickets.filter((t) => t.labels.includes('ai-managed')).length;
  const successfulPipelines = pipelines.filter((p) => p.status === 'success').length;
  const failedPipelines = pipelines.filter((p) => p.status === 'failed').length;
  const runningPipelines = pipelines.filter((p) => p.status === 'running').length;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-gray-400 text-sm mt-0.5">
          Overview of pipelines, tickets, and AI workflow status
        </p>
      </div>

      {/* Connection indicator */}
      <div className="flex items-center gap-2 mb-6">
        <span
          className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`}
        />
        <span className="text-xs text-gray-500">
          {connected ? 'Live updates connected' : 'Disconnected from live updates'}
        </span>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={GitBranch}
          label="Total Pipelines"
          value={pipelines.length}
          sub={`${runningPipelines} running`}
          loading={pipelinesLoading}
        />
        <StatCard
          icon={CheckCircle}
          label="Successful"
          value={successfulPipelines}
          sub="pipelines"
          valueColor="text-green-400"
          loading={pipelinesLoading}
        />
        <StatCard
          icon={XCircle}
          label="Failed"
          value={failedPipelines}
          sub="pipelines"
          valueColor={failedPipelines > 0 ? 'text-red-400' : undefined}
          loading={pipelinesLoading}
        />
        <StatCard
          icon={Ticket}
          label="AI Tickets"
          value={aiManagedCount}
          sub="ai-managed label"
          valueColor="text-purple-400"
          loading={ticketsLoading}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Pipeline chart */}
        <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-gray-400" />
            Pipeline Status Distribution
          </h2>
          {pipelinesLoading ? (
            <div className="h-32 flex items-center justify-center text-gray-500 text-sm animate-pulse">
              Loading...
            </div>
          ) : pipelineChartData.length === 0 ? (
            <div className="h-32 flex items-center justify-center text-gray-500 text-sm">
              No pipeline data
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={140}>
              <BarChart data={pipelineChartData} margin={{ top: 5, right: 5, bottom: 5, left: -20 }}>
                <XAxis dataKey="status" tick={{ fill: '#6b7280', fontSize: 11 }} />
                <YAxis tick={{ fill: '#6b7280', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1a1f2e',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '8px',
                    color: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {pipelineChartData.map((entry, index) => (
                    <Cell key={index} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Workflow status */}
        <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <Activity className="w-4 h-4 text-gray-400" />
            Workflow Status
          </h2>
          {workflowStatus ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-400">Current Status</span>
                <StatusBadge status={workflowStatus.status} />
              </div>
              {workflowStatus.currentRun && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-400">Run ID</span>
                    <span className="text-xs font-mono text-gray-300">
                      {workflowStatus.currentRun.id.substring(0, 8)}...
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-400">Processed</span>
                    <span className="text-sm text-gray-300">
                      {workflowStatus.currentRun.ticketsProcessed} tickets
                    </span>
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    <span className="text-xs text-green-400">
                      ✓ {workflowStatus.currentRun.ticketsSucceeded} succeeded
                    </span>
                    {workflowStatus.currentRun.ticketsFailed > 0 && (
                      <span className="text-xs text-red-400">
                        ✗ {workflowStatus.currentRun.ticketsFailed} failed
                      </span>
                    )}
                  </div>
                </>
              )}
              {!workflowStatus.currentRun && workflowStatus.status === 'idle' && (
                <p className="text-sm text-gray-500">
                  No active run. Go to the{' '}
                  <a href="/workflow" className="text-blue-400 hover:underline">Workflow</a>{' '}
                  page to start one.
                </p>
              )}
            </div>
          ) : (
            <div className="animate-pulse text-gray-500 text-sm">Loading...</div>
          )}
        </div>
      </div>

      {/* Recent tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <Ticket className="w-4 h-4 text-gray-400" />
            Recent AI-Managed Tickets
          </h2>
          {ticketsLoading ? (
            <div className="animate-pulse text-gray-500 text-sm">Loading...</div>
          ) : tickets.length === 0 ? (
            <p className="text-sm text-gray-500">No ai-managed tickets found</p>
          ) : (
            <div className="space-y-2">
              {tickets.slice(0, 5).map((ticket) => (
                <div
                  key={ticket.id}
                  className="flex items-center gap-2 p-2 rounded bg-white/5"
                >
                  <StatusBadge status={ticket.status} size="sm" />
                  <span className="text-xs font-mono text-blue-400">{ticket.key}</span>
                  <span className="text-xs text-gray-300 truncate">{ticket.summary}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live agent log */}
        <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <Bot className="w-4 h-4 text-gray-400" />
            Live Agent Log
          </h2>
          <AgentLog
            logs={agentLogs.slice(-50)}
            maxHeight="200px"
            showAgent={true}
          />
        </div>
      </div>
    </div>
  );
}

interface StatCardProps {
  icon: React.ElementType;
  label: string;
  value: number;
  sub: string;
  valueColor?: string;
  loading?: boolean;
}

function StatCard({ icon: Icon, label, value, sub, valueColor = 'text-white', loading }: StatCardProps) {
  return (
    <div className="bg-[#1a1f2e] border border-white/10 rounded-lg p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-gray-500 mb-1">{label}</p>
          {loading ? (
            <div className="h-7 w-16 bg-white/10 rounded animate-pulse" />
          ) : (
            <p className={`text-2xl font-bold ${valueColor}`}>{value}</p>
          )}
          <p className="text-xs text-gray-600 mt-1">{sub}</p>
        </div>
        <Icon className="w-5 h-5 text-gray-600" />
      </div>
    </div>
  );
}
