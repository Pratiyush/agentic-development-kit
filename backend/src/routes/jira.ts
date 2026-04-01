import { Router, Request, Response } from 'express';
import {
  getAIManagedTickets,
  getTicket,
  getTicketComments,
  addComment,
  transitionTicket,
} from '../integrations/jira';

const router = Router();

// GET /api/jira/tickets
router.get('/tickets', async (_req: Request, res: Response) => {
  try {
    const tickets = await getAIManagedTickets();
    res.json({ tickets, total: tickets.length });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

// GET /api/jira/tickets/:key
router.get('/tickets/:key', async (req: Request, res: Response) => {
  try {
    const ticket = await getTicket(req.params.key);
    res.json(ticket);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('404') || message.includes('not found')) {
      res.status(404).json({ error: `Ticket ${req.params.key} not found` });
    } else {
      res.status(500).json({ error: message });
    }
  }
});

// GET /api/jira/tickets/:key/comments
router.get('/tickets/:key/comments', async (req: Request, res: Response) => {
  try {
    const comments = await getTicketComments(req.params.key);
    res.json({ comments, total: comments.length });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

// GET /api/jira/tickets/:key/subtasks
router.get('/tickets/:key/subtasks', async (req: Request, res: Response) => {
  try {
    const ticket = await getTicket(req.params.key);
    res.json({ subtasks: ticket.subtasks, total: ticket.subtasks.length });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

// POST /api/jira/tickets/:key/comment
router.post('/tickets/:key/comment', async (req: Request, res: Response) => {
  try {
    const { body } = req.body;
    if (!body || typeof body !== 'string') {
      res.status(400).json({ error: 'Comment body is required' });
      return;
    }
    await addComment(req.params.key, body);
    res.json({ message: 'Comment added successfully' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

// POST /api/jira/tickets/:key/transition
router.post('/tickets/:key/transition', async (req: Request, res: Response) => {
  try {
    const { status } = req.body;
    if (!status || typeof status !== 'string') {
      res.status(400).json({ error: 'Status is required' });
      return;
    }
    await transitionTicket(req.params.key, status);
    res.json({ message: `Ticket ${req.params.key} transitioned to ${status}` });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(400).json({ error: message });
  }
});

export default router;
