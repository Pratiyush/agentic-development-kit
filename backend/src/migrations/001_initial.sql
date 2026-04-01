-- Agentic Development Kit - Initial Schema
-- Run automatically by PostgreSQL on first startup

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Workflow runs table
CREATE TABLE IF NOT EXISTS workflow_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'running',
  tickets_processed INTEGER DEFAULT 0,
  tickets_succeeded INTEGER DEFAULT 0,
  tickets_failed INTEGER DEFAULT 0,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ticket processing results
CREATE TABLE IF NOT EXISTS ticket_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  run_id UUID REFERENCES workflow_runs(id) ON DELETE CASCADE,
  ticket_key VARCHAR(50) NOT NULL,
  success BOOLEAN NOT NULL,
  mr_url TEXT,
  error TEXT,
  subtasks_created INTEGER DEFAULT 0,
  files_generated INTEGER DEFAULT 0,
  review_score INTEGER,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ticket_results_run_id ON ticket_results(run_id);
CREATE INDEX IF NOT EXISTS idx_ticket_results_ticket_key ON ticket_results(ticket_key);

-- Agent logs (persistent)
CREATE TABLE IF NOT EXISTS agent_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  run_id UUID REFERENCES workflow_runs(id) ON DELETE SET NULL,
  agent VARCHAR(50) NOT NULL,
  level VARCHAR(10) NOT NULL,
  message TEXT NOT NULL,
  ticket_key VARCHAR(50),
  data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_logs_run_id ON agent_logs(run_id);
CREATE INDEX IF NOT EXISTS idx_agent_logs_ticket_key ON agent_logs(ticket_key);
CREATE INDEX IF NOT EXISTS idx_agent_logs_created_at ON agent_logs(created_at DESC);
