import { config } from '../config';
import { SubtaskSuggestion } from './analyzer';
import { createSubtask, JiraSubtask } from '../integrations/jira';
import { emitAgentLog } from '../websocket';

export interface CreatedSubtask extends JiraSubtask {
  technicalDetails: string;
  estimatedHours: number;
}

export async function createSubtasks(
  parentTicketKey: string,
  suggestions: SubtaskSuggestion[]
): Promise<CreatedSubtask[]> {
  emitAgentLog({
    agent: 'taskCreator',
    level: 'info',
    message: `Creating ${suggestions.length} sub-tasks for ${parentTicketKey}`,
    ticketId: parentTicketKey,
  });

  const created: CreatedSubtask[] = [];

  for (const suggestion of suggestions) {
    try {
      const description = buildSubtaskDescription(suggestion);

      const subtask = await createSubtask({
        parentKey: parentTicketKey,
        summary: suggestion.title,
        description,
        labels: [config.jira.subtaskLabel],
        priority: suggestion.priority,
      });

      created.push({
        ...subtask,
        technicalDetails: suggestion.technicalDetails,
        estimatedHours: suggestion.estimatedHours,
      });

      emitAgentLog({
        agent: 'taskCreator',
        level: 'info',
        message: `Created sub-task ${subtask.key}: ${subtask.summary}`,
        ticketId: parentTicketKey,
        data: { subtaskKey: subtask.key },
      });

      // Small delay to avoid rate limiting
      await sleep(500);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      emitAgentLog({
        agent: 'taskCreator',
        level: 'error',
        message: `Failed to create sub-task "${suggestion.title}": ${message}`,
        ticketId: parentTicketKey,
      });
      // Continue with remaining subtasks even if one fails
    }
  }

  emitAgentLog({
    agent: 'taskCreator',
    level: 'info',
    message: `Created ${created.length}/${suggestions.length} sub-tasks for ${parentTicketKey}`,
    ticketId: parentTicketKey,
  });

  return created;
}

function buildSubtaskDescription(suggestion: SubtaskSuggestion): string {
  const parts = [
    suggestion.description,
    '',
    '--- Technical Details ---',
    suggestion.technicalDetails,
    '',
    `Estimated effort: ${suggestion.estimatedHours} hour(s)`,
    '',
    `Labels: ${config.jira.subtaskLabel}`,
    '',
    '_This sub-task was automatically created by the AI development agent._',
  ];
  return parts.join('\n');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
