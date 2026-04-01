import { JiraTicket, addComment, transitionTicket } from '../integrations/jira';
import { buildContext } from './context';
import { analyzeTicket } from '../agents/analyzer';
import { createSubtasks } from '../agents/taskCreator';
import { generateCode } from '../agents/coder';
import { reviewCode, fixIssues } from '../agents/reviewer';
import { pushMR } from '../agents/mrPusher';
import { emitAgentLog, emitTicketUpdate, emitWorkflowStep } from '../websocket';
import { config } from '../config';

export interface TicketProcessingResult {
  ticketKey: string;
  success: boolean;
  mrUrl?: string;
  error?: string;
  subtasksCreated?: number;
  filesGenerated?: number;
  reviewScore?: number;
  skipped?: boolean;
  skipReason?: string;
}

export async function processTicket(
  ticket: JiraTicket,
  runId: string
): Promise<TicketProcessingResult> {
  const ticketKey = ticket.key;

  emitAgentLog({
    agent: 'engine',
    level: 'info',
    message: `Starting processing for ticket ${ticketKey}: ${ticket.summary}`,
    ticketId: ticketKey,
  });

  emitTicketUpdate(ticketKey, 'processing');

  try {
    // Step 1: Build context
    emitWorkflowStep({
      runId,
      step: 'context',
      status: 'running',
      message: `Building context for ${ticketKey}`,
      ticketId: ticketKey,
    });

    const context = await buildContext(ticket);

    emitWorkflowStep({
      runId,
      step: 'context',
      status: 'complete',
      message: `Context built for ${ticketKey}`,
      ticketId: ticketKey,
    });

    // Step 2: Analyze ticket
    emitWorkflowStep({
      runId,
      step: 'analyze',
      status: 'running',
      message: `Analyzing ticket ${ticketKey}`,
      ticketId: ticketKey,
    });

    const analysis = await analyzeTicket(context);

    emitWorkflowStep({
      runId,
      step: 'analyze',
      status: 'complete',
      message: `Analysis complete: ${analysis.complexity} complexity`,
      ticketId: ticketKey,
      data: analysis,
    });

    // Step 3: Create sub-tasks if needed
    let subtasksCreated = 0;
    if (analysis.needsBreakdown && config.workflow.autoCreateSubtasks) {
      emitWorkflowStep({
        runId,
        step: 'subtasks',
        status: 'running',
        message: `Creating ${analysis.suggestedSubtasks.length} sub-tasks for ${ticketKey}`,
        ticketId: ticketKey,
      });

      const created = await createSubtasks(ticketKey, analysis.suggestedSubtasks);
      subtasksCreated = created.length;

      emitWorkflowStep({
        runId,
        step: 'subtasks',
        status: 'complete',
        message: `Created ${subtasksCreated} sub-tasks`,
        ticketId: ticketKey,
        data: { subtasksCreated },
      });

      await addComment(
        ticketKey,
        `🤖 AI Agent created ${subtasksCreated} sub-tasks:\n${created.map((s) => `- ${s.key}: ${s.summary}`).join('\n')}`
      );
    }

    // Step 4: Generate code
    emitWorkflowStep({
      runId,
      step: 'codegen',
      status: 'running',
      message: `Generating code for ${ticketKey}`,
      ticketId: ticketKey,
    });

    // Use Codex CLI for high complexity tickets
    const useCodexCli = analysis.complexity === 'high';
    const codeResult = await generateCode(ticket, context, useCodexCli);

    emitWorkflowStep({
      runId,
      step: 'codegen',
      status: 'complete',
      message: `Generated ${codeResult.files.length} file(s)`,
      ticketId: ticketKey,
      data: { fileCount: codeResult.files.length, usedCodexCli: codeResult.usedCodexCli },
    });

    // Step 5: Code review
    emitWorkflowStep({
      runId,
      step: 'review',
      status: 'running',
      message: `Reviewing code for ${ticketKey}`,
      ticketId: ticketKey,
    });

    let reviewResult = await reviewCode(codeResult.files, ticketKey, ticket.summary);

    // Step 6: Fix issues if needed
    if (!reviewResult.approved && reviewResult.requiredFixes.length > 0) {
      emitWorkflowStep({
        runId,
        step: 'review',
        status: 'running',
        message: `Fixing ${reviewResult.requiredFixes.length} review issue(s)`,
        ticketId: ticketKey,
        data: { issueCount: reviewResult.requiredFixes.length },
      });

      const fixedFiles = await fixIssues(codeResult.files, reviewResult.requiredFixes, ticketKey);
      codeResult.files = fixedFiles;

      // Re-review the fixed code
      reviewResult = await reviewCode(fixedFiles, ticketKey, ticket.summary);

      if (!reviewResult.approved) {
        emitAgentLog({
          agent: 'reviewer',
          level: 'warn',
          message: `Code still has issues after fix attempt for ${ticketKey}, score: ${reviewResult.score}`,
          ticketId: ticketKey,
        });
      }
    }

    emitWorkflowStep({
      runId,
      step: 'review',
      status: 'complete',
      message: `Review complete: score=${reviewResult.score}, approved=${reviewResult.approved}`,
      ticketId: ticketKey,
      data: { score: reviewResult.score, approved: reviewResult.approved },
    });

    // Step 7: Create MR (even if review score is borderline, let humans decide)
    if (!config.workflow.autoCreateMr) {
      emitAgentLog({
        agent: 'mrPusher',
        level: 'info',
        message: `MR creation disabled, skipping for ${ticketKey}`,
        ticketId: ticketKey,
      });
      return {
        ticketKey,
        success: true,
        subtasksCreated,
        filesGenerated: codeResult.files.length,
        reviewScore: reviewResult.score,
      };
    }

    emitWorkflowStep({
      runId,
      step: 'mr',
      status: 'running',
      message: `Creating Merge Request for ${ticketKey}`,
      ticketId: ticketKey,
    });

    const mrResult = await pushMR(
      ticket,
      codeResult.files,
      codeResult.commitMessage,
      codeResult.summary
    );

    emitWorkflowStep({
      runId,
      step: 'mr',
      status: 'complete',
      message: `MR created: ${mrResult.mrUrl}`,
      ticketId: ticketKey,
      data: { mrUrl: mrResult.mrUrl, mrIid: mrResult.mrIid },
    });

    // Step 8: Update Jira ticket
    await addComment(
      ticketKey,
      `🤖 AI Agent created Merge Request:\n` +
        `**MR:** ${mrResult.mrUrl}\n` +
        `**Branch:** \`${mrResult.branchName}\`\n` +
        `**Files:** ${codeResult.files.map((f) => f.filePath).join(', ')}\n` +
        `**Review Score:** ${reviewResult.score}/100\n\n` +
        `${codeResult.summary}\n\n` +
        `*Review notes:* ${reviewResult.summary}`
    );

    // Transition to "In Review" if possible
    try {
      await transitionTicket(ticketKey, 'In Review');
    } catch {
      // Transition may not be available - that's ok
    }

    emitTicketUpdate(ticketKey, 'mr-created', { mrUrl: mrResult.mrUrl });

    emitAgentLog({
      agent: 'engine',
      level: 'info',
      message: `Successfully processed ticket ${ticketKey}: MR at ${mrResult.mrUrl}`,
      ticketId: ticketKey,
    });

    return {
      ticketKey,
      success: true,
      mrUrl: mrResult.mrUrl,
      subtasksCreated,
      filesGenerated: codeResult.files.length,
      reviewScore: reviewResult.score,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);

    emitAgentLog({
      agent: 'engine',
      level: 'error',
      message: `Failed to process ticket ${ticketKey}: ${message}`,
      ticketId: ticketKey,
    });

    emitWorkflowStep({
      runId,
      step: 'error',
      status: 'error',
      message: `Error processing ${ticketKey}: ${message}`,
      ticketId: ticketKey,
    });

    emitTicketUpdate(ticketKey, 'error', { error: message });

    // Add error comment to Jira
    try {
      await addComment(
        ticketKey,
        `🤖 AI Agent encountered an error while processing this ticket:\n\`${message}\`\n\n_Manual intervention required._`
      );
    } catch {
      // Don't fail on comment error
    }

    return {
      ticketKey,
      success: false,
      error: message,
    };
  }
}
