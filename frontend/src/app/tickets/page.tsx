'use client';

import { RefreshCw, Ticket, AlertCircle, Tag } from 'lucide-react';
import { useTickets } from '@/hooks/useTickets';
import { TicketCard } from '@/components/TicketCard';

const JIRA_BASE_URL = process.env.NEXT_PUBLIC_JIRA_BASE_URL || '';

const STATUSES = ['To Do', 'In Progress', 'In Review', 'Done'];

export default function TicketsPage() {
  const { tickets, total, isLoading, error, refresh } = useTickets();

  const byStatus = STATUSES.reduce((acc: Record<string, typeof tickets>, s) => {
    acc[s] = tickets.filter((t) => t.status === s);
    return acc;
  }, {});

  const otherTickets = tickets.filter((t) => !STATUSES.includes(t.status));

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Ticket className="w-6 h-6 text-gray-400" />
            Jira Tickets
          </h1>
          <p className="text-gray-400 text-sm mt-0.5">
            Tickets with{' '}
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded text-xs">
              <Tag className="w-2.5 h-2.5" />
              ai-managed
            </span>{' '}
            label — {total} total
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

      {/* Error state */}
      {error && (
        <div className="flex items-center gap-2 p-3 mb-4 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error.message || 'Failed to load tickets. Check your Jira configuration.'}
        </div>
      )}

      {/* Loading skeleton */}
      {isLoading && tickets.length === 0 && (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 bg-[#1a1f2e] rounded-lg animate-pulse" />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && tickets.length === 0 && (
        <div className="flex flex-col items-center justify-center h-64 text-gray-500">
          <Ticket className="w-12 h-12 mb-3 opacity-30" />
          <p className="text-sm">No ai-managed tickets found</p>
          <p className="text-xs mt-1 text-gray-600">
            Add the <code className="bg-white/10 px-1 rounded">ai-managed</code> label to Jira tickets to process them
          </p>
        </div>
      )}

      {/* Kanban-style columns */}
      {tickets.length > 0 && (
        <div className="space-y-6">
          {STATUSES.map((status) => {
            const statusTickets = byStatus[status] || [];
            if (statusTickets.length === 0) return null;
            return (
              <div key={status}>
                <div className="flex items-center gap-2 mb-3">
                  <h2 className="text-sm font-semibold text-gray-300">{status}</h2>
                  <span className="bg-white/10 text-gray-400 text-xs px-1.5 py-0.5 rounded-full">
                    {statusTickets.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {statusTickets.map((ticket) => (
                    <TicketCard key={ticket.id} ticket={ticket} jiraBaseUrl={JIRA_BASE_URL} />
                  ))}
                </div>
              </div>
            );
          })}

          {otherTickets.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <h2 className="text-sm font-semibold text-gray-300">Other</h2>
                <span className="bg-white/10 text-gray-400 text-xs px-1.5 py-0.5 rounded-full">
                  {otherTickets.length}
                </span>
              </div>
              <div className="space-y-2">
                {otherTickets.map((ticket) => (
                  <TicketCard key={ticket.id} ticket={ticket} jiraBaseUrl={JIRA_BASE_URL} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
