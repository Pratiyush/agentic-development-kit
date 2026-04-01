import OpenAI from 'openai';
import { config } from '../config';
import { TaskContext } from '../workflow/context';
import { emitAgentLog } from '../websocket';

export interface AnalysisResult {
  needsBreakdown: boolean;
  complexity: 'low' | 'medium' | 'high';
  estimatedSubtasks: number;
  suggestedSubtasks: SubtaskSuggestion[];
  technicalNotes: string;
  riskFactors: string[];
  implementationApproach: string;
}

export interface SubtaskSuggestion {
  title: string;
  description: string;
  priority: 'Low' | 'Medium' | 'High';
  estimatedHours: number;
  technicalDetails: string;
}

let openaiClient: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: config.openai.apiKey });
  }
  return openaiClient;
}

const ANALYZER_SYSTEM_PROMPT = `You are a senior software architect analyzing Jira tickets for an AI-driven development system.
Your job is to:
1. Assess the complexity of the ticket
2. Determine if it should be broken down into sub-tasks
3. If breakdown is needed, suggest specific, actionable sub-tasks
4. Provide technical notes and implementation approach

Be precise and technical. Focus on implementable work items.
Always respond with valid JSON matching the exact schema provided.`;

export async function analyzeTicket(context: TaskContext): Promise<AnalysisResult> {
  const openai = getOpenAI();
  const ticketKey = context.ticket.key;

  emitAgentLog({
    agent: 'analyzer',
    level: 'info',
    message: `Analyzing ticket ${ticketKey}: ${context.ticket.summary}`,
    ticketId: ticketKey,
  });

  const prompt = `Analyze this Jira ticket and provide a structured analysis:

${context.contextSummary}

Determine:
1. Does this ticket need to be broken into sub-tasks? (needsBreakdown: true if the work spans multiple files, services, or would take >1 day)
2. What is the complexity? (low/medium/high)
3. If breakdown needed, suggest 2-5 concrete sub-tasks with clear technical scope
4. What is the implementation approach?
5. What are the risk factors?

Return a JSON object with this exact structure:
{
  "needsBreakdown": boolean,
  "complexity": "low" | "medium" | "high",
  "estimatedSubtasks": number,
  "suggestedSubtasks": [
    {
      "title": "string",
      "description": "string (detailed technical description)",
      "priority": "Low" | "Medium" | "High",
      "estimatedHours": number,
      "technicalDetails": "string (files to change, APIs to use, etc.)"
    }
  ],
  "technicalNotes": "string",
  "riskFactors": ["string"],
  "implementationApproach": "string"
}`;

  try {
    const response = await openai.chat.completions.create({
      model: config.openai.model,
      messages: [
        { role: 'system', content: ANALYZER_SYSTEM_PROMPT },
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

    const result = JSON.parse(content) as AnalysisResult;

    emitAgentLog({
      agent: 'analyzer',
      level: 'info',
      message: `Analysis complete for ${ticketKey}: complexity=${result.complexity}, needsBreakdown=${result.needsBreakdown}, subtasks=${result.estimatedSubtasks}`,
      ticketId: ticketKey,
      data: { complexity: result.complexity, needsBreakdown: result.needsBreakdown },
    });

    return result;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    emitAgentLog({
      agent: 'analyzer',
      level: 'error',
      message: `Analysis failed for ${ticketKey}: ${message}`,
      ticketId: ticketKey,
    });
    throw new Error(`Analyzer failed for ${ticketKey}: ${message}`);
  }
}
