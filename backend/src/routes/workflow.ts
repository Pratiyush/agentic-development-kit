import { Router, Request, Response } from 'express';
import {
  startWorkflowRun,
  stopWorkflow,
  getStatus,
  getRunHistory,
  getRunById,
  getCurrentRunId,
  startPolling,
  stopPolling,
} from '../workflow/engine';

const router = Router();

// GET /api/workflow/status
router.get('/status', (_req: Request, res: Response) => {
  const status = getStatus();
  const currentRunId = getCurrentRunId();
  const currentRun = currentRunId ? getRunById(currentRunId) : null;

  res.json({
    status,
    currentRunId,
    currentRun,
    timestamp: new Date().toISOString(),
  });
});

// POST /api/workflow/start
router.post('/start', async (_req: Request, res: Response) => {
  try {
    const run = await startWorkflowRun();
    res.status(202).json({
      message: 'Workflow started',
      runId: run.id,
      startedAt: run.startedAt,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('already running')) {
      res.status(409).json({ error: message });
    } else {
      res.status(500).json({ error: message });
    }
  }
});

// POST /api/workflow/stop
router.post('/stop', async (_req: Request, res: Response) => {
  try {
    await stopWorkflow();
    res.json({ message: 'Workflow stop requested' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(400).json({ error: message });
  }
});

// GET /api/workflow/history
router.get('/history', (_req: Request, res: Response) => {
  const history = getRunHistory();
  res.json({ runs: history, total: history.length });
});

// GET /api/workflow/history/:runId
router.get('/history/:runId', (req: Request, res: Response) => {
  const run = getRunById(req.params.runId);
  if (!run) {
    res.status(404).json({ error: 'Run not found' });
    return;
  }
  res.json(run);
});

// POST /api/workflow/polling/start
router.post('/polling/start', (_req: Request, res: Response) => {
  startPolling();
  res.json({ message: 'Polling started' });
});

// POST /api/workflow/polling/stop
router.post('/polling/stop', (_req: Request, res: Response) => {
  stopPolling();
  res.json({ message: 'Polling stopped' });
});

export default router;
