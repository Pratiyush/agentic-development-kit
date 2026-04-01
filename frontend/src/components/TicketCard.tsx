'use client';

import { useState } from 'react';
import { MessageSquare, Link2, Tag, Clock, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { StatusBadge } from './StatusBadge';
import { JiraTicket } from '@/lib/api';
import { clsx } from 'clsx';

interface TicketCardProps {
  ticket: JiraTicket;
  jiraBaseUrl?: string;
}

const priorityColors: Record<string, string> = {
  Highest: 'text-red-400',
  High: 'text-orange-400',
  Medium: 'text-yellow-400',
  Low: 'text-blue-400',
  Lowest: 'text-gray-400',
};

export function TicketCard({ ticket, jiraBaseUrl }: TicketCardProps) {
  const [expanded, setExpanded] = useState(false);

  const jiraUrl = jiraBaseUrl ? `${jiraBaseUrl}/browse/${ticket.key}` : '#';
  const timeAgo = ticket.updated
    ? formatDistanceToNow(new Date(ticket.updated), { addSuffix: true })
    : '';

  return (
    <div className="bg-[#1a1f2e] border border-white/10 rounded-lg overflow-hidden hover:border-white/20 transition-colors">
      <div
        className="p-4 cursor-pointer select-none"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <a
                href={jiraUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-xs font-mono text-blue-400 hover:text-blue-300 flex items-center gap-0.5"
              >
                {ticket.key}
                <ExternalLink className="w-3 h-3" />
              </a>
              <StatusBadge status={ticket.status} />
              <span className={clsx('text-xs font-medium', priorityColors[ticket.priority] || 'text-gray-400')}>
                {ticket.priority}
              </span>
            </div>
            <p className="text-sm text-white font-medium leading-snug truncate">
              {ticket.summary}
            </p>
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              <span className="text-xs text-gray-500">{ticket.issueType}</span>
              {ticket.assignee && (
                <span className="text-xs text-gray-400">@{ticket.assignee}</span>
              )}
              {ticket.comments.length > 0 && (
                <span className="flex items-center gap-1 text-xs text-gray-500">
                  <MessageSquare className="w-3 h-3" />
                  {ticket.comments.length}
                </span>
              )}
              <span className="flex items-center gap-1 text-xs text-gray-500">
                <Clock className="w-3 h-3" />
                {timeAgo}
              </span>
            </div>
          </div>
          <div className="flex-shrink-0">
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-gray-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-500" />
            )}
          </div>
        </div>

        {/* Labels */}
        {ticket.labels.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2.5">
            {ticket.labels.map((label) => (
              <span
                key={label}
                className={clsx(
                  'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs',
                  label === 'ai-managed'
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                    : label === 'ai-managed-subtask'
                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                    : 'bg-white/5 text-gray-400 border border-white/10'
                )}
              >
                <Tag className="w-2.5 h-2.5" />
                {label}
              </span>
            ))}
          </div>
        )}
      </div>

      {expanded && (
        <div className="border-t border-white/10 px-4 pb-4 pt-3 space-y-3">
          {ticket.description && (
            <div>
              <div className="text-xs text-gray-500 mb-1 uppercase tracking-wider">Description</div>
              <p className="text-sm text-gray-300 leading-relaxed line-clamp-4">
                {ticket.description}
              </p>
            </div>
          )}

          {ticket.subtasks.length > 0 && (
            <div>
              <div className="text-xs text-gray-500 mb-1.5 uppercase tracking-wider">
                Sub-tasks ({ticket.subtasks.length})
              </div>
              <div className="space-y-1">
                {ticket.subtasks.map((sub) => (
                  <div key={sub.id} className="flex items-center gap-2 text-sm">
                    <StatusBadge status={sub.status} size="sm" />
                    <span className="text-xs font-mono text-blue-400">{sub.key}</span>
                    <span className="text-xs text-gray-300 truncate">{sub.summary}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {ticket.comments.length > 0 && (
            <div>
              <div className="text-xs text-gray-500 mb-1.5 uppercase tracking-wider">
                Recent Comments
              </div>
              <div className="space-y-2">
                {ticket.comments.slice(-3).map((comment) => (
                  <div key={comment.id} className="bg-white/5 rounded p-2.5">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="text-xs font-medium text-gray-300">{comment.author}</span>
                      <span className="text-xs text-gray-600">
                        {formatDistanceToNow(new Date(comment.created), { addSuffix: true })}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 line-clamp-3">{comment.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
