import { JiraTicket } from '../integrations/jira';
import { ConfluencePage, searchByTicketKey } from '../integrations/confluence';
import { CodeSearchHit, LogHit, searchCode, searchRecentErrors } from '../integrations/elasticsearch';
import { getDatabaseSchema } from '../integrations/database';

export interface TaskContext {
  ticket: JiraTicket;
  relatedTickets: JiraTicket[];
  confluencePages: ConfluencePage[];
  codeSearchResults: CodeSearchHit[];
  databaseSchema: string;
  recentErrors: LogHit[];
  contextSummary: string;
}

export async function buildContext(ticket: JiraTicket): Promise<TaskContext> {
  console.log(`[Context] Building context for ticket ${ticket.key}`);

  const searchQuery = `${ticket.summary} ${ticket.description?.substring(0, 100) || ''}`.trim();

  // Fetch all context sources in parallel
  const [confluencePages, codeSearchResults, databaseSchema, recentErrors] =
    await Promise.allSettled([
      searchByTicketKey(ticket.key).catch(() => []),
      searchCode(searchQuery, 5).catch(() => []),
      getDatabaseSchema().catch(() => 'Schema unavailable'),
      searchRecentErrors(undefined, 24, 10).catch(() => []),
    ]);

  const context: TaskContext = {
    ticket,
    relatedTickets: ticket.linkedIssues.map((li) => ({
      id: li.id,
      key: li.key,
      summary: li.summary,
      description: null,
      status: li.status,
      priority: 'Medium',
      assignee: null,
      reporter: 'Unknown',
      labels: [],
      issueType: 'Story',
      created: '',
      updated: '',
      subtasks: [],
      comments: [],
      linkedIssues: [],
    })),
    confluencePages:
      confluencePages.status === 'fulfilled' ? confluencePages.value : [],
    codeSearchResults:
      codeSearchResults.status === 'fulfilled' ? codeSearchResults.value : [],
    databaseSchema:
      databaseSchema.status === 'fulfilled'
        ? databaseSchema.value
        : 'Schema unavailable',
    recentErrors:
      recentErrors.status === 'fulfilled' ? recentErrors.value : [],
    contextSummary: '',
  };

  context.contextSummary = buildContextSummary(context);

  console.log(
    `[Context] Built context for ${ticket.key}: ` +
      `${context.confluencePages.length} confluence pages, ` +
      `${context.codeSearchResults.length} code results, ` +
      `${context.recentErrors.length} recent errors`
  );

  return context;
}

function buildContextSummary(context: TaskContext): string {
  const parts: string[] = [];

  parts.push(`## Ticket: ${context.ticket.key}`);
  parts.push(`**Summary:** ${context.ticket.summary}`);
  if (context.ticket.description) {
    parts.push(`**Description:** ${context.ticket.description.substring(0, 500)}`);
  }
  parts.push(`**Status:** ${context.ticket.status} | **Priority:** ${context.ticket.priority}`);
  parts.push(`**Labels:** ${context.ticket.labels.join(', ')}`);

  if (context.ticket.comments.length > 0) {
    parts.push('\n## Recent Comments');
    context.ticket.comments.slice(-3).forEach((c) => {
      parts.push(`- [${c.author}]: ${c.body.substring(0, 200)}`);
    });
  }

  if (context.relatedTickets.length > 0) {
    parts.push('\n## Related Tickets');
    context.relatedTickets.slice(0, 3).forEach((t) => {
      parts.push(`- ${t.key}: ${t.summary} (${t.status})`);
    });
  }

  if (context.confluencePages.length > 0) {
    parts.push('\n## Relevant Documentation');
    context.confluencePages.slice(0, 2).forEach((p) => {
      parts.push(`### ${p.title}`);
      parts.push(p.body.substring(0, 400));
    });
  }

  if (context.codeSearchResults.length > 0) {
    parts.push('\n## Related Code');
    context.codeSearchResults.slice(0, 3).forEach((hit) => {
      parts.push(`### ${hit._source.filePath} (${hit._source.language})`);
      parts.push('```');
      parts.push(hit._source.content.substring(0, 300));
      parts.push('```');
    });
  }

  if (context.databaseSchema && context.databaseSchema !== 'Schema unavailable') {
    parts.push('\n## Database Schema (excerpt)');
    parts.push('```sql');
    parts.push(context.databaseSchema.substring(0, 800));
    parts.push('```');
  }

  if (context.recentErrors.length > 0) {
    parts.push('\n## Recent Errors (last 24h)');
    context.recentErrors.slice(0, 5).forEach((err) => {
      parts.push(`- [${err._source['@timestamp']}] ${err._source.service}: ${err._source.message}`);
    });
  }

  return parts.join('\n');
}
