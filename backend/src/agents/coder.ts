import OpenAI from 'openai';
import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { config } from '../config';
import { TaskContext } from '../workflow/context';
import { JiraTicket } from '../integrations/jira';
import { emitAgentLog } from '../websocket';

export interface GeneratedFile {
  filePath: string;
  content: string;
  language: string;
  isNew: boolean;
}

export interface CodeGenerationResult {
  files: GeneratedFile[];
  commitMessage: string;
  summary: string;
  approach: string;
  usedCodexCli: boolean;
}

let openaiClient: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: config.openai.apiKey });
  }
  return openaiClient;
}

const CODER_SYSTEM_PROMPT = `You are an expert software engineer implementing features based on Jira tickets.
You write clean, well-tested, production-ready code.

Guidelines:
- Write complete, working implementations (not placeholders or stubs)
- Include proper error handling
- Follow existing code patterns shown in the context
- Add JSDoc/TSDoc comments for public APIs
- Ensure TypeScript types are correct and complete
- Consider edge cases

Always respond with valid JSON matching the exact schema provided.`;

export async function generateCode(
  ticket: JiraTicket,
  context: TaskContext,
  useCodexCli = false
): Promise<CodeGenerationResult> {
  emitAgentLog({
    agent: 'coder',
    level: 'info',
    message: `Starting code generation for ${ticket.key} using ${useCodexCli ? 'Codex CLI' : 'OpenAI'}`,
    ticketId: ticket.key,
  });

  if (useCodexCli) {
    return generateWithCodexCli(ticket, context);
  }
  return generateWithOpenAI(ticket, context);
}

async function generateWithOpenAI(
  ticket: JiraTicket,
  context: TaskContext
): Promise<CodeGenerationResult> {
  const openai = getOpenAI();

  const prompt = `Implement the following Jira ticket:

${context.contextSummary}

Generate the code needed to implement this ticket. Return a JSON object with:
{
  "files": [
    {
      "filePath": "relative/path/from/repo/root.ts",
      "content": "complete file content here",
      "language": "typescript",
      "isNew": true
    }
  ],
  "commitMessage": "feat(scope): implement <summary>",
  "summary": "brief summary of what was implemented",
  "approach": "description of implementation approach"
}

Important:
- Return complete file contents, not diffs
- Use realistic file paths consistent with the codebase
- The commit message should follow conventional commits format
- Include all necessary files (implementation + tests if applicable)`;

  try {
    const response = await openai.chat.completions.create({
      model: config.openai.model,
      messages: [
        { role: 'system', content: CODER_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      max_tokens: config.openai.maxTokens,
      temperature: config.openai.temperature,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from OpenAI');
    }

    const result = JSON.parse(content) as Omit<CodeGenerationResult, 'usedCodexCli'>;

    emitAgentLog({
      agent: 'coder',
      level: 'info',
      message: `Code generation complete for ${ticket.key}: ${result.files.length} file(s) generated`,
      ticketId: ticket.key,
      data: { fileCount: result.files.length, files: result.files.map((f) => f.filePath) },
    });

    return { ...result, usedCodexCli: false };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    emitAgentLog({
      agent: 'coder',
      level: 'error',
      message: `Code generation failed for ${ticket.key}: ${message}`,
      ticketId: ticket.key,
    });
    throw new Error(`Code generation failed: ${message}`);
  }
}

async function generateWithCodexCli(
  ticket: JiraTicket,
  context: TaskContext
): Promise<CodeGenerationResult> {
  // Write context to a temp file for codex to use
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentdev-'));
  const contextFile = path.join(tmpDir, 'context.md');
  const outputFile = path.join(tmpDir, 'output.json');

  try {
    fs.writeFileSync(contextFile, context.contextSummary, 'utf-8');

    const codexPrompt =
      `Implement the following Jira ticket: "${ticket.summary}"\n\n` +
      `Ticket ID: ${ticket.key}\n` +
      `Description: ${ticket.description || 'See context file'}\n\n` +
      `Context file: ${contextFile}\n\n` +
      `Output the generated files as JSON to: ${outputFile}\n` +
      `Format: { "files": [{ "filePath": string, "content": string, "language": string, "isNew": boolean }], "commitMessage": string, "summary": string, "approach": string }`;

    emitAgentLog({
      agent: 'coder',
      level: 'info',
      message: `Running Codex CLI for ticket ${ticket.key}`,
      ticketId: ticket.key,
    });

    await runCodexCli(codexPrompt, config.workflow.codeGenTimeout);

    // Check if output file was created
    if (fs.existsSync(outputFile)) {
      const output = JSON.parse(fs.readFileSync(outputFile, 'utf-8'));
      return { ...output, usedCodexCli: true };
    }

    // Fallback to OpenAI if codex didn't produce output
    emitAgentLog({
      agent: 'coder',
      level: 'warn',
      message: `Codex CLI did not produce output for ${ticket.key}, falling back to OpenAI`,
      ticketId: ticket.key,
    });
    return generateWithOpenAI(ticket, context);
  } finally {
    // Cleanup temp dir
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }
}

function runCodexCli(prompt: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      'codex',
      ['--model', config.openai.model, '--approval-mode', 'full-auto', prompt],
      {
        env: { ...process.env, OPENAI_API_KEY: config.openai.apiKey },
        timeout: timeoutMs,
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    let stdout = '';
    let stderr = '';

    proc.stdout?.on('data', (data: Buffer) => {
      stdout += data.toString();
    });

    proc.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Codex CLI exited with code ${code}: ${stderr}`));
      }
    });

    proc.on('error', (err) => {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(new Error('Codex CLI not found. Install with: npm install -g @openai/codex'));
      } else {
        reject(err);
      }
    });
  });
}
