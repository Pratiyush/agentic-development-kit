import OpenAI from 'openai';
import { config } from '../config';
import { GeneratedFile } from './coder';
import { emitAgentLog } from '../websocket';

export interface ReviewIssue {
  severity: 'critical' | 'major' | 'minor' | 'suggestion';
  file: string;
  line?: number;
  description: string;
  suggestion: string;
}

export interface ReviewResult {
  approved: boolean;
  score: number; // 0-100
  issues: ReviewIssue[];
  summary: string;
  strengths: string[];
  requiredFixes: ReviewIssue[];
}

let openaiClient: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: config.openai.apiKey });
  }
  return openaiClient;
}

const REVIEWER_SYSTEM_PROMPT = `You are a senior software engineer performing code review for an automated AI development system.
Review the code for:
1. Correctness and logic errors
2. Security vulnerabilities (injection, auth issues, data exposure)
3. Performance issues
4. Code style and best practices
5. Missing error handling
6. Edge cases not covered
7. TypeScript type safety

Be thorough but practical. Approve code that is good enough for a feature branch with minor issues.
Reject code that has critical bugs, security issues, or fundamentally wrong approach.

Respond with valid JSON matching the exact schema provided.`;

export async function reviewCode(
  files: GeneratedFile[],
  ticketKey: string,
  ticketSummary: string
): Promise<ReviewResult> {
  const openai = getOpenAI();

  emitAgentLog({
    agent: 'reviewer',
    level: 'info',
    message: `Starting code review for ${ticketKey}: ${files.length} file(s)`,
    ticketId: ticketKey,
  });

  const filesForReview = files
    .map(
      (f) =>
        `### File: ${f.filePath} (${f.language}) ${f.isNew ? '[NEW]' : '[MODIFIED]'}\n\`\`\`${f.language}\n${f.content}\n\`\`\``
    )
    .join('\n\n');

  const prompt = `Review the following code changes for Jira ticket ${ticketKey}: "${ticketSummary}"

${filesForReview}

Provide a detailed code review. Return a JSON object with:
{
  "approved": boolean (true if code can proceed to MR with at most minor issues),
  "score": number (0-100, where 80+ is approvable),
  "issues": [
    {
      "severity": "critical" | "major" | "minor" | "suggestion",
      "file": "filepath",
      "line": number | null,
      "description": "what the issue is",
      "suggestion": "how to fix it"
    }
  ],
  "summary": "overall review summary",
  "strengths": ["what was done well"],
  "requiredFixes": [] (subset of issues that MUST be fixed before merge - severity critical or major)
}`;

  try {
    const response = await openai.chat.completions.create({
      model: config.openai.model,
      messages: [
        { role: 'system', content: REVIEWER_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      max_tokens: config.openai.maxTokens,
      temperature: 0.1, // Low temperature for consistent reviews
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from OpenAI');
    }

    const result = JSON.parse(content) as ReviewResult;

    emitAgentLog({
      agent: 'reviewer',
      level: result.approved ? 'info' : 'warn',
      message: `Review complete for ${ticketKey}: score=${result.score}, approved=${result.approved}, issues=${result.issues.length}`,
      ticketId: ticketKey,
      data: {
        score: result.score,
        approved: result.approved,
        issueCount: result.issues.length,
        criticalCount: result.issues.filter((i) => i.severity === 'critical').length,
      },
    });

    return result;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    emitAgentLog({
      agent: 'reviewer',
      level: 'error',
      message: `Code review failed for ${ticketKey}: ${message}`,
      ticketId: ticketKey,
    });
    throw new Error(`Code review failed: ${message}`);
  }
}

export async function fixIssues(
  files: GeneratedFile[],
  issues: ReviewIssue[],
  ticketKey: string
): Promise<GeneratedFile[]> {
  const openai = getOpenAI();

  emitAgentLog({
    agent: 'reviewer',
    level: 'info',
    message: `Fixing ${issues.length} review issue(s) for ${ticketKey}`,
    ticketId: ticketKey,
  });

  const issuesList = issues
    .map(
      (i) =>
        `- [${i.severity.toUpperCase()}] ${i.file}${i.line ? `:${i.line}` : ''}: ${i.description}\n  Fix: ${i.suggestion}`
    )
    .join('\n');

  const filesContent = files
    .map((f) => `### ${f.filePath}\n\`\`\`${f.language}\n${f.content}\n\`\`\``)
    .join('\n\n');

  const prompt = `Fix the following issues found in the code review for ticket ${ticketKey}:

## Issues to Fix:
${issuesList}

## Current Code:
${filesContent}

Return the fixed files as JSON:
{
  "files": [
    {
      "filePath": "same path as original",
      "content": "complete fixed file content",
      "language": "same language",
      "isNew": same as original
    }
  ]
}

Only return files that needed changes.`;

  const response = await openai.chat.completions.create({
    model: config.openai.model,
    messages: [
      {
        role: 'system',
        content: 'You are an expert software engineer fixing code review issues. Return complete fixed file contents.',
      },
      { role: 'user', content: prompt },
    ],
    response_format: { type: 'json_object' },
    max_tokens: config.openai.maxTokens,
    temperature: config.openai.temperature,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error('Empty response from OpenAI when fixing issues');
  }

  const result = JSON.parse(content) as { files: GeneratedFile[] };
  const fixedFilePaths = new Set(result.files.map((f) => f.filePath));

  // Merge fixed files with unchanged files
  const mergedFiles = files.map((original) => {
    const fixed = result.files.find((f) => f.filePath === original.filePath);
    return fixed || original;
  });

  // Add any new files that weren't in the original set
  for (const fixedFile of result.files) {
    if (!fixedFilePaths.has(fixedFile.filePath)) {
      // Already merged above
    }
  }

  emitAgentLog({
    agent: 'reviewer',
    level: 'info',
    message: `Fixed ${result.files.length} file(s) for ${ticketKey}`,
    ticketId: ticketKey,
  });

  return mergedFiles;
}
