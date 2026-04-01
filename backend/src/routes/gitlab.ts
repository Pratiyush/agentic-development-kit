import { Router, Request, Response } from 'express';
import {
  listPipelines,
  getPipeline,
  getPipelineJobs,
  retryPipeline,
  cancelPipeline,
  getMRs,
  getProject,
} from '../integrations/gitlab';

const router = Router();

// GET /api/gitlab/project
router.get('/project', async (_req: Request, res: Response) => {
  try {
    const project = await getProject();
    res.json(project);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

// GET /api/gitlab/pipelines
router.get('/pipelines', async (req: Request, res: Response) => {
  try {
    const limit = parseInt((req.query.limit as string) || '20', 10);
    const pipelines = await listPipelines(limit);
    res.json({ pipelines, total: pipelines.length });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

// GET /api/gitlab/pipelines/:id
router.get('/pipelines/:id', async (req: Request, res: Response) => {
  try {
    const pipelineId = parseInt(req.params.id, 10);
    if (isNaN(pipelineId)) {
      res.status(400).json({ error: 'Invalid pipeline ID' });
      return;
    }
    const pipeline = await getPipeline(pipelineId);
    res.json(pipeline);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

// GET /api/gitlab/pipelines/:id/jobs
router.get('/pipelines/:id/jobs', async (req: Request, res: Response) => {
  try {
    const pipelineId = parseInt(req.params.id, 10);
    if (isNaN(pipelineId)) {
      res.status(400).json({ error: 'Invalid pipeline ID' });
      return;
    }
    const jobs = await getPipelineJobs(pipelineId);
    res.json({ jobs });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

// POST /api/gitlab/pipelines/:id/retry
router.post('/pipelines/:id/retry', async (req: Request, res: Response) => {
  try {
    const pipelineId = parseInt(req.params.id, 10);
    if (isNaN(pipelineId)) {
      res.status(400).json({ error: 'Invalid pipeline ID' });
      return;
    }
    const pipeline = await retryPipeline(pipelineId);
    res.json({ message: 'Pipeline retry triggered', pipeline });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

// POST /api/gitlab/pipelines/:id/cancel
router.post('/pipelines/:id/cancel', async (req: Request, res: Response) => {
  try {
    const pipelineId = parseInt(req.params.id, 10);
    if (isNaN(pipelineId)) {
      res.status(400).json({ error: 'Invalid pipeline ID' });
      return;
    }
    const pipeline = await cancelPipeline(pipelineId);
    res.json({ message: 'Pipeline cancelled', pipeline });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

// GET /api/gitlab/mrs
router.get('/mrs', async (req: Request, res: Response) => {
  try {
    const state = (req.query.state as 'opened' | 'closed' | 'merged' | 'all') || 'opened';
    const mrs = await getMRs(state);
    res.json({ mergeRequests: mrs, total: mrs.length });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

export default router;
