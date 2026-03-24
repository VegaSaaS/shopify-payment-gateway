import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { paynkolayRouter } from './routes/paynkolay';
import { shopifyRouter } from './routes/shopify';
import { dashboardRouter, sendPaymentPage } from './routes/dashboard';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/paynkolay', paynkolayRouter);
app.use('/shopify', shopifyRouter);
app.use('/dashboard', dashboardRouter);
app.get('/payment', sendPaymentPage);

// Health check
app.get('/health', (_, res) => res.json({ status: 'ok', uptime: process.uptime() }));

app.listen(PORT, () => console.log(`Gateway running on port ${PORT}`));

export default app;
