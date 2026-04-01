'use client';

import { CheckCircle, XCircle, Loader2, Circle } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { WorkflowStep } from '@/hooks/useWorkflow';
import { clsx } from 'clsx';

interface WorkflowTimelineProps {
  steps: WorkflowStep[];
  currentTicket?: string;
}

const stepLabels: Record<string, string> = {
  context: 'Build Context',
  analyze: 'Analyze Ticket',
  subtasks: 'Create Sub-tasks',
  codegen: 'Generate Code',
  review: 'Code Review',
  mr: 'Create MR',
  error: 'Error',
};

export function WorkflowTimeline({ steps, currentTicket }: WorkflowTimelineProps) {
  if (steps.length === 0) {
    return (
      <div className="flex items-center justify-center h-32 text-gray-500 text-sm">
        No workflow steps yet. Start a workflow run to see progress here.
      </div>
    );
  }

  // Group steps by ticket
  const grouped = steps.reduce((acc: Record<string, WorkflowStep[]>, step) => {
    const key = step.ticketId || 'general';
    if (!acc[key]) acc[key] = [];
    acc[key].push(step);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      {Object.entries(grouped).map(([ticketId, ticketSteps]) => (
        <div key={ticketId}>
          {ticketId !== 'general' && (
            <div className="flex items-center gap-2 mb-3">
              <div className="text-xs font-mono text-blue-400 font-medium">{ticketId}</div>
              {ticketId === currentTicket && (
                <span className="text-xs bg-blue-500/20 text-blue-300 border border-blue-500/30 px-1.5 py-0.5 rounded-full">
                  Processing
                </span>
              )}
            </div>
          )}
          <div className="relative">
            {/* Vertical line */}
            <div className="absolute left-[11px] top-0 bottom-0 w-px bg-white/10" />

            <div className="space-y-2">
              {ticketSteps.map((step, idx) => (
                <TimelineItem key={`${step.step}-${idx}`} step={step} />
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function TimelineItem({ step }: { step: WorkflowStep }) {
  const label = stepLabels[step.step] || step.step;

  return (
    <div className="flex items-start gap-3">
      <div className="flex-shrink-0 mt-0.5">
        {step.status === 'complete' && (
          <CheckCircle className="w-5 h-5 text-green-400" />
        )}
        {step.status === 'running' && (
          <Loader2 className="w-5 h-5 text-blue-400 animate-spin" />
        )}
        {step.status === 'error' && (
          <XCircle className="w-5 h-5 text-red-400" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={clsx(
              'text-sm font-medium',
              step.status === 'complete' && 'text-gray-300',
              step.status === 'running' && 'text-white',
              step.status === 'error' && 'text-red-400'
            )}
          >
            {label}
          </span>
          <span className="text-xs text-gray-600">
            {formatDistanceToNow(new Date(step.timestamp), { addSuffix: true })}
          </span>
        </div>
        <p
          className={clsx(
            'text-xs mt-0.5',
            step.status === 'error' ? 'text-red-400' : 'text-gray-500'
          )}
        >
          {step.message}
        </p>
        {step.data != null && typeof step.data === 'object' && !Array.isArray(step.data) && (
          <StepData data={step.data as Record<string, unknown>} />
        )}
      </div>
    </div>
  );
}

function StepData({ data }: { data: Record<string, unknown> }) {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined && v !== null);
  if (entries.length === 0) return null;

  return (
    <div className="mt-1 flex flex-wrap gap-2">
      {entries.slice(0, 4).map(([key, value]) => {
        if (key === 'mrUrl' && typeof value === 'string') {
          return (
            <a
              key={key}
              href={value}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-blue-400 hover:text-blue-300 underline"
            >
              View MR
            </a>
          );
        }
        if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
          return (
            <span key={key} className="text-xs bg-white/5 text-gray-400 px-1.5 py-0.5 rounded">
              {key}: {String(value)}
            </span>
          );
        }
        return null;
      })}
    </div>
  );
}
