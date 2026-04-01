'use client';

import { useRef, useEffect } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { clsx } from 'clsx';

interface LogEntry {
  agent: string;
  level: string;
  message: string;
  timestamp: string;
  ticketId?: string;
}

interface AgentLogProps {
  logs: LogEntry[];
  maxHeight?: string;
  showAgent?: boolean;
  autoScroll?: boolean;
}

const levelColors: Record<string, string> = {
  info: 'text-gray-300',
  warn: 'text-yellow-400',
  error: 'text-red-400',
  debug: 'text-gray-500',
};

const levelBg: Record<string, string> = {
  info: '',
  warn: 'bg-yellow-500/5',
  error: 'bg-red-500/10',
  debug: '',
};

const agentColors: Record<string, string> = {
  analyzer: 'text-purple-400',
  taskCreator: 'text-indigo-400',
  coder: 'text-cyan-400',
  reviewer: 'text-orange-400',
  mrPusher: 'text-pink-400',
  engine: 'text-gray-400',
};

export function AgentLog({ logs, maxHeight = '400px', showAgent = true, autoScroll = true }: AgentLogProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  if (logs.length === 0) {
    return (
      <div className="flex items-center justify-center h-24 text-gray-600 text-sm font-mono">
        No logs yet...
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      className="overflow-y-auto font-mono text-xs"
      style={{ maxHeight }}
    >
      <div className="space-y-0.5">
        {logs.map((log, idx) => (
          <div
            key={idx}
            className={clsx(
              'flex items-start gap-2 px-2 py-1 rounded',
              levelBg[log.level] || ''
            )}
          >
            <span className="text-gray-600 flex-shrink-0 tabular-nums">
              {new Date(log.timestamp).toLocaleTimeString()}
            </span>
            <span
              className={clsx(
                'uppercase text-[10px] font-bold w-8 flex-shrink-0 mt-px',
                log.level === 'error' ? 'text-red-400' :
                log.level === 'warn' ? 'text-yellow-400' :
                log.level === 'debug' ? 'text-gray-600' :
                'text-gray-500'
              )}
            >
              {log.level.substring(0, 4)}
            </span>
            {showAgent && (
              <span className={clsx('flex-shrink-0 w-20 truncate', agentColors[log.agent] || 'text-gray-500')}>
                [{log.agent}]
              </span>
            )}
            {log.ticketId && (
              <span className="text-blue-500 flex-shrink-0">{log.ticketId}</span>
            )}
            <span className={clsx('flex-1 break-all', levelColors[log.level] || 'text-gray-300')}>
              {log.message}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
