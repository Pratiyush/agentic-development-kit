# Agentic Development Kit

An autonomous development system that integrates GitLab, Jira, OpenAI, and Codex CLI to automatically process Jira tickets, generate code, perform reviews, and create Merge Requests.

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                   Next.js Frontend                   │
│  Dashboard │ Pipelines │ Tickets │ Workflow Timeline  │
└──────────────────────┬──────────────────────────────┘
                       │ REST API + WebSocket
┌──────────────────────▼──────────────────────────────┐
│              Node.js/Express Backend                  │
│  Routes: /gitlab  /jira  /workflow  /agents           │
│  WebSocket: real-time workflow progress events        │
└──────────────────────┬──────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────┐
│                  Workflow Engine                       │
│  1. Poll Jira for ai-managed tickets                  │
│  2. Fetch context (ES, Confluence, DB, Jira)          │
│  3. Analyze + break down into sub-tasks (OpenAI)      │
│  4. Generate code (OpenAI + Codex CLI)                │
│  5. Review code (OpenAI)                              │
│  6. Fix issues from review                            │
│  7. Push MR to GitLab                                 │
│  8. Update Jira ticket                                │
└──────────────────────┬──────────────────────────────┘
                       │
    ┌──────────────────┼──────────────────────┐
    │                  │                       │
┌───▼───┐       ┌──────▼──────┐        ┌──────▼──────┐
│ Jira  │       │   GitLab    │        │  OpenAI /   │
│  API  │       │     API     │        │  Codex CLI  │
└───────┘       └─────────────┘        └─────────────┘
    │
┌───▼───────────────────────────────────┐
│  Context Sources                       │
│  • Elasticsearch (code + logs search) │
│  • Confluence (documentation)         │
│  • PostgreSQL (schema + data)         │
└───────────────────────────────────────┘
```

## Prerequisites

- Node.js 18+
- Docker and Docker Compose
- OpenAI API key
- GitLab instance with API access
- Jira Cloud account with API token
- Confluence account (optional)
- Codex CLI installed globally: `npm install -g @openai/codex`

## Quick Start

### 1. Clone and install dependencies

```bash
git clone <repo-url>
cd agentic-development-kit
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env with your API keys and configuration
```

### 3. Start infrastructure

```bash
npm run docker:up
```

This starts:
- PostgreSQL on port 5432
- Elasticsearch on port 9200
- Kibana on port 5601

### 4. Start the development servers

```bash
npm run dev
```

This starts:
- Backend API on http://localhost:3001
- Frontend on http://localhost:3000

## Configuration

### Required Environment Variables

| Variable | Description |
|----------|-------------|
| `OPENAI_API_KEY` | OpenAI API key for GPT-4o |
| `GITLAB_URL` | GitLab instance URL |
| `GITLAB_TOKEN` | GitLab personal access token |
| `GITLAB_PROJECT_ID` | Target project ID |
| `JIRA_BASE_URL` | Jira Cloud URL |
| `JIRA_USER_EMAIL` | Jira account email |
| `JIRA_API_TOKEN` | Jira API token |
| `DATABASE_URL` | PostgreSQL connection string |
| `ELASTICSEARCH_URL` | Elasticsearch URL |

See `.env.example` for the full list with descriptions.

## Agentic Workflow

### How it works

The workflow engine polls Jira every 60 seconds (configurable) for tickets with the label `ai-managed`.

For each ticket found:

1. **Context Aggregation** - Fetches related content from:
   - Jira comments and linked issues
   - Confluence pages matching the ticket topic
   - Elasticsearch code search results
   - Recent error logs from Elasticsearch
   - Database schema information

2. **Task Analysis** - Uses GPT-4o to analyze if the ticket needs to be broken down into sub-tasks. Creates structured Jira sub-tasks with the label `ai-managed-subtask`.

3. **Code Generation** - For each sub-task, uses either:
   - OpenAI GPT-4o directly for smaller tasks
   - Codex CLI (`codex --approval-mode full-auto`) for larger implementations

4. **Code Review** - GPT-4o reviews the generated code for:
   - Correctness and logic errors
   - Security issues
   - Code style and best practices
   - Missing edge cases

5. **Issue Fixing** - If review finds issues, re-generates or patches the code

6. **MR Creation** - Creates a GitLab Merge Request with:
   - Descriptive title and body
   - Link to Jira ticket
   - Code diff summary

7. **Jira Update** - Updates the ticket with MR link and status transition

### Triggering a workflow run

**Via API:**
```bash
curl -X POST http://localhost:3001/api/workflow/start
```

**Via UI:**
Navigate to the Workflow page and click "Start Workflow Run"

### Monitoring

The frontend dashboard shows:
- **Pipelines** - All GitLab CI/CD pipelines with real-time status
- **Tickets** - Jira tickets with `ai-managed` label and their processing status
- **Workflow** - Live timeline of the current workflow run with agent step logs

## API Reference

### Workflow Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/workflow/start` | Start a workflow run |
| `POST` | `/api/workflow/stop` | Stop the current run |
| `GET` | `/api/workflow/status` | Get current workflow status |
| `GET` | `/api/workflow/history` | Get run history |

### GitLab Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/gitlab/pipelines` | List pipelines |
| `GET` | `/api/gitlab/pipelines/:id` | Get pipeline details |
| `POST` | `/api/gitlab/pipelines/:id/retry` | Retry a pipeline |
| `POST` | `/api/gitlab/pipelines/:id/cancel` | Cancel a pipeline |

### Jira Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/jira/tickets` | List ai-managed tickets |
| `GET` | `/api/jira/tickets/:id` | Get ticket details |
| `GET` | `/api/jira/tickets/:id/subtasks` | Get ticket sub-tasks |

### Agent Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/agents/status` | Get all agent statuses |
| `GET` | `/api/agents/:name/logs` | Get agent logs |

## WebSocket Events

Connect to `ws://localhost:3001` to receive real-time updates:

```javascript
const ws = new WebSocket('ws://localhost:3001');
ws.onmessage = (event) => {
  const { type, payload } = JSON.parse(event.data);
  // Event types:
  // workflow:start    - Workflow run started
  // workflow:step     - A workflow step completed
  // workflow:complete - Workflow run completed
  // workflow:error    - An error occurred
  // agent:log         - Agent produced a log line
  // ticket:update     - A ticket status changed
  // pipeline:update   - A pipeline status changed
};
```

## Development

### Project Structure

```
agentic-development-kit/
├── backend/           # Node.js/Express API + Workflow Engine
│   └── src/
│       ├── agents/    # AI agent implementations
│       ├── integrations/  # External API clients
│       ├── routes/    # REST API routes
│       └── workflow/  # Orchestration engine
└── frontend/          # Next.js React UI
    └── src/
        ├── app/       # Next.js App Router pages
        ├── components/ # Reusable UI components
        ├── hooks/     # Data fetching hooks
        └── lib/       # API client utilities
```

### Adding a new integration

1. Create a client in `backend/src/integrations/`
2. Add required env vars to `.env.example`
3. Register the client in `backend/src/config.ts`
4. Use in workflow steps or routes as needed

### Adding a new agent

1. Create the agent in `backend/src/agents/`
2. Implement the `AgentResult` return type
3. Add it to the workflow sequence in `backend/src/workflow/engine.ts`
4. Emit WebSocket events for UI visibility

## License

MIT
