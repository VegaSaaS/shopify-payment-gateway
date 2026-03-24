import { Router } from 'express';

export const paynkolayRouter = Router();

// Webhook endpoint - Paynkolay'dan gelen bildirimleri alır
paynkolayRouter.post('/webhook', (req, res) => {
  console.log('[Paynkolay] Webhook received:', req.body);
  res.json({ status: 'ok' });
});
