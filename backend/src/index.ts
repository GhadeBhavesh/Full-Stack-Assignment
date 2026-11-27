import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import catalogueRoutes from './routes/catalogueRoutes.js';
import designRoutes from './routes/designRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import proofRoutes from './routes/proofRoutes.js';
import csvMergeRoutes from './routes/csvMergeRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: (origin, cb) => {
      if (
        !origin ||
        origin === env.frontendUrl ||
        origin.startsWith('http://localhost:') ||
        origin.endsWith('.vercel.app')
      ) {
        cb(null, true);
      } else {
        cb(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'digital-heroes-api',
    supabase: env.isSupabaseConfigured ? 'connected' : 'local_fallback',
    stripe: env.isStripeConfigured ? 'test_mode' : 'local_simulation',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', catalogueRoutes);
app.use('/api', designRoutes);
app.use('/api', orderRoutes);
app.use('/api/proofs', proofRoutes);
app.use('/api/csv-merge', csvMergeRoutes);
app.use('/api/admin', adminRoutes);

// Global error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[API Error]', err);
  res.status(400).json({ error: err.message || 'Internal server error' });
});

if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  app.listen(env.port, () => {
    console.log(`Digital Heroes API listening on http://localhost:${env.port}`);
  });
}

export default app;
