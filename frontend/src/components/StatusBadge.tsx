import { clsx } from 'clsx';

type BadgeVariant =
  | 'running'
  | 'success'
  | 'failed'
  | 'pending'
  | 'canceled'
  | 'skipped'
  | 'manual'
  | 'idle'
  | 'error'
  | 'processing'
  | 'default';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
  showDot?: boolean;
}

const statusMap: Record<string, { variant: BadgeVariant; label: string }> = {
  // Pipeline statuses
  running: { variant: 'running', label: 'Running' },
  success: { variant: 'success', label: 'Success' },
  passed: { variant: 'success', label: 'Passed' },
  failed: { variant: 'failed', label: 'Failed' },
  pending: { variant: 'pending', label: 'Pending' },
  waiting_for_resource: { variant: 'pending', label: 'Waiting' },
  preparing: { variant: 'pending', label: 'Preparing' },
  created: { variant: 'pending', label: 'Created' },
  canceled: { variant: 'canceled', label: 'Canceled' },
  skipped: { variant: 'skipped', label: 'Skipped' },
  manual: { variant: 'manual', label: 'Manual' },
  scheduled: { variant: 'manual', label: 'Scheduled' },
  // Workflow statuses
  idle: { variant: 'idle', label: 'Idle' },
  stopping: { variant: 'pending', label: 'Stopping' },
  completed: { variant: 'success', label: 'Completed' },
  stopped: { variant: 'canceled', label: 'Stopped' },
  // Agent statuses
  error: { variant: 'error', label: 'Error' },
  processing: { variant: 'running', label: 'Processing' },
  'mr-created': { variant: 'success', label: 'MR Created' },
  // Jira statuses
  'To Do': { variant: 'pending', label: 'To Do' },
  'In Progress': { variant: 'running', label: 'In Progress' },
  'In Review': { variant: 'manual', label: 'In Review' },
  Done: { variant: 'success', label: 'Done' },
  Resolved: { variant: 'success', label: 'Resolved' },
};

const variantClasses: Record<BadgeVariant, string> = {
  running: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  success: 'bg-green-500/20 text-green-400 border-green-500/30',
  failed: 'bg-red-500/20 text-red-400 border-red-500/30',
  pending: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  canceled: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
  skipped: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
  manual: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  idle: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
  error: 'bg-red-500/20 text-red-400 border-red-500/30',
  processing: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  default: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
};

const dotClasses: Record<BadgeVariant, string> = {
  running: 'bg-blue-400 animate-pulse',
  success: 'bg-green-400',
  failed: 'bg-red-400',
  pending: 'bg-yellow-400',
  canceled: 'bg-gray-400',
  skipped: 'bg-gray-400',
  manual: 'bg-purple-400',
  idle: 'bg-gray-400',
  error: 'bg-red-400',
  processing: 'bg-blue-400 animate-pulse',
  default: 'bg-gray-400',
};

export function StatusBadge({ status, size = 'md', showDot = true }: StatusBadgeProps) {
  const mapped = statusMap[status] || { variant: 'default' as BadgeVariant, label: status };
  const variant = mapped.variant;

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border font-medium',
        variantClasses[variant],
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      )}
    >
      {showDot && (
        <span className={clsx('inline-block rounded-full', dotClasses[variant], 'w-1.5 h-1.5')} />
      )}
      {mapped.label}
    </span>
  );
}
