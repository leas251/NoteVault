import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { ensureStorageStructure } from './services/fileService';
import { initSetupToken } from './services/authService';
import { notebooksRouter } from './routes/notebooks';
import { imagesRouter } from './routes/images';
import { settingsRouter } from './routes/settings';
import { authRouter } from './routes/auth';
import { adminRouter } from './routes/admin';
import { requireAuth } from './middleware/requireAuth';
import { errorHandler } from './middleware/errorHandler';

ensureStorageStructure();

if (process.env.AUTH_ENABLED === 'true') {
  const setupToken = initSetupToken();
  if (setupToken) {
    console.log('');
    console.log('============================================================');
    console.log(' NoteVault — FIRST RUN DETECTED');
    console.log(' Open the app and complete setup using this token:');
    console.log('');
    console.log(`  SETUP TOKEN: ${setupToken}`);
    console.log('');
    console.log('============================================================');
    console.log('');
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    console.error('WARNING: JWT_SECRET is not set or is shorter than 32 characters.');
    console.error('Set a strong JWT_SECRET environment variable before running in production.');
  }
}

const app = express();
const PORT = process.env.PORT || 3001;

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '50mb' }));

// Rate limiting on login
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Too many login attempts, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Health check (no auth required)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth/login', loginLimiter);
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/notebooks', requireAuth, notebooksRouter);
app.use('/api/images', imagesRouter);
app.use('/api/settings', settingsRouter);

// Serve React client in production
if (process.env.NODE_ENV === 'production') {
  const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`NoteVault server running on http://localhost:${PORT}`);
});
