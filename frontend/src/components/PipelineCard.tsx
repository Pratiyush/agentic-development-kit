'use client';

import { useState } from 'react';
import { GitBranch, Clock, ExternalLink, RefreshCw, XCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { StatusBadge } from './StatusBadge';
import { usePipelineJobs } from '@/hooks/usePipelines';
import { retryPipeline, cancelPipeline, Pipeline } from '@/lib/api';
import { clsx } from 'clsx';

interface PipelineCardProps {
  pipeline: Pipeline;
  onRefresh?: () => void;
}

export function PipelineCard({ pipeline, onRefresh }: PipelineCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const { jobs, isLoading: jobsLoading } = usePipelineJobs(expanded ? pipeline.id : null);

  const handleRetry = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsRetrying(true);
    try {
      await retryPipeline(pipeline.id);
      onRefresh?.();
    } catch (err) {
      console.error('Retry failed:', err);
    } finally {
      setIsRetrying(false);
    }
  };

  const handleCancel = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsCancelling(true);
    try {
      await cancelPipeline(pipeline.id);
      onRefresh?.();
    } catch (err) {
      console.error('Cancel failed:', err);
    } finally {
      setIsCancelling(false);
    }
  };

  const duration = pipeline.duration
    ? `${Math.floor(pipeline.duration / 60)}m ${pipeline.duration % 60}s`
    : null;

  const timeAgo = formatDistanceToNow(new Date(pipeline.created_at), { addSuffix: true });

  // Group jobs by stage
  const stages = jobs.reduce((acc: Record<string, typeof jobs>, job) => {
    if (!acc[job.stage]) acc[job.stage] = [];
    acc[job.stage].push(job);
    return acc;
  }, {});

  return (
    <div className="bg-[#1a1f2e] border border-white/10 rounded-lg overflow-hidden hover:border-white/20 transition-colors">
      <div
        className="p-4 cursor-pointer select-none"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5">
              <StatusBadge status={pipeline.status} />
              <span className="text-xs text-gray-500">#{pipeline.id}</span>
            </div>
            <div className="flex items-center gap-1.5 text-sm text-gray-300">
              <GitBranch className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
              <span className="truncate font-mono text-xs">{pipeline.ref}</span>
            </div>
            <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {timeAgo}
              </span>
              {duration && (
                <span>{duration}</span>
              )}
              {pipeline.coverage && (
                <span>{pipeline.coverage}% coverage</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {pipeline.status === 'failed' && (
              <button
                onClick={handleRetry}
                disabled={isRetrying}
                className={clsx(
                  'p-1.5 rounded text-gray-400 hover:text-white hover:bg-white/10 transition-colors',
                  isRetrying && 'opacity-50 cursor-not-allowed'
                )}
                title="Retry pipeline"
              >
                <RefreshCw className={clsx('w-3.5 h-3.5', isRetrying && 'animate-spin')} />
              </button>
            )}
            {pipeline.status === 'running' && (
              <button
                onClick={handleCancel}
                disabled={isCancelling}
                className="p-1.5 rounded text-gray-400 hover:text-red-400 hover:bg-red-400/10 transition-colors"
                title="Cancel pipeline"
              >
                <XCircle className="w-3.5 h-3.5" />
              </button>
            )}
            <a
              href={pipeline.web_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="p-1.5 rounded text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
              title="Open in GitLab"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-gray-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-500" />
            )}
          </div>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-white/10 px-4 pb-4 pt-3">
          {jobsLoading ? (
            <div className="text-xs text-gray-500 animate-pulse">Loading jobs...</div>
          ) : Object.keys(stages).length === 0 ? (
            <div className="text-xs text-gray-500">No jobs found</div>
          ) : (
            <div className="space-y-2">
              {Object.entries(stages).map(([stage, stageJobs]) => (
                <div key={stage}>
                  <div className="text-xs text-gray-500 mb-1 uppercase tracking-wider">{stage}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {stageJobs.map((job) => (
                      <a
                        key={job.id}
                        href={job.web_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-2 py-1 rounded bg-white/5 hover:bg-white/10 transition-colors"
                      >
                        <StatusBadge status={job.status} size="sm" showDot={true} />
                        <span className="text-xs text-gray-300">{job.name}</span>
                        {job.duration && (
                          <span className="text-xs text-gray-500">
                            {Math.round(job.duration)}s
                          </span>
                        )}
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
