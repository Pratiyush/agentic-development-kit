'use client';

import { RefreshCw, GitBranch, AlertCircle } from 'lucide-react';
import { usePipelines } from '@/hooks/usePipelines';
import { PipelineCard } from '@/components/PipelineCard';
import { StatusBadge } from '@/components/StatusBadge';

const STATUSES = ['running', 'success', 'failed', 'pending', 'canceled'];

export default function PipelinesPage() {
  const { pipelines, total, isLoading, error, refresh } = usePipelines(30);

  const statusCounts = pipelines.reduce((acc: Record<string, number>, p) => {
    acc[p.status] = (acc[p.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <GitBranch className="w-6 h-6 text-gray-400" />
            Pipelines
          </h1>
          <p className="text-gray-400 text-sm mt-0.5">
            GitLab CI/CD pipeline status — {total} total
          </p>
        </div>
        <button
          onClick={() => refresh()}
          disabled={isLoading}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-gray-300 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Status filter pills */}
      <div className="flex flex-wrap gap-2 mb-5">
        <span className="text-xs text-gray-500 self-center mr-1">Filter:</span>
        {STATUSES.map((status) => (
          <div key={status} className="flex items-center gap-1.5">
            <StatusBadge status={status} size="sm" />
            {statusCounts[status] !== undefined && (
              <span className="text-xs text-gray-500">{statusCounts[status]}</span>
            )}
          </div>
        ))}
      </div>

      {/* Error state */}
      {error && (
        <div className="flex items-center gap-2 p-3 mb-4 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error.message || 'Failed to load pipelines. Check your GitLab configuration.'}
        </div>
      )}

      {/* Loading skeleton */}
      {isLoading && pipelines.length === 0 && (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-24 bg-[#1a1f2e] rounded-lg animate-pulse" />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && pipelines.length === 0 && (
        <div className="flex flex-col items-center justify-center h-64 text-gray-500">
          <GitBranch className="w-12 h-12 mb-3 opacity-30" />
          <p className="text-sm">No pipelines found</p>
          <p className="text-xs mt-1 text-gray-600">Check your GitLab configuration</p>
        </div>
      )}

      {/* Pipelines list */}
      {pipelines.length > 0 && (
        <div className="space-y-3">
          {pipelines.map((pipeline) => (
            <PipelineCard key={pipeline.id} pipeline={pipeline} onRefresh={refresh} />
          ))}
        </div>
      )}
    </div>
  );
}
