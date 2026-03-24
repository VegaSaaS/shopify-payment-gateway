import { Router, type Request, type Response } from 'express';
import path from 'path';

export const dashboardRouter = Router();

dashboardRouter.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../../dashboard/index.html'));
});

export const sendPaymentPage = (_req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, '../../dashboard/payment.html'));
};
