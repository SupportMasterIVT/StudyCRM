import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { ok, fail } from './utils/response.js';

import authRoutes from './routes/auth.js';
import leadRoutes from './routes/leads.js';
import applicationRoutes from './routes/applications.js';
import documentRoutes from './routes/documents.js';
import counselorRoutes from './routes/counselors.js';
import activityRoutes from './routes/activity.js';
import reportRoutes from './routes/reports.js';
import webhookRoutes from './routes/webhooks.js';
import trackerWebhookRoutes from './routes/trackerWebhooks.js';
import locationRoutes from './routes/locations.js';
import duplicateRoutes from './routes/duplicates.js';
import configRoutes from './routes/config.js';
import trackerProgrammeImportRoutes from './routes/trackerProgrammeImport.js';
import editRequestRoutes from './routes/editRequests.js';
import alertRoutes from './routes/alerts.js';
import notificationRoutes from './routes/notifications.js';
import studentRoutes from './routes/students.js';
import transactionRoutes from './routes/transactions.js';
import referralRoutes from './routes/referrals.js';
import commTemplateRoutes from './routes/commTemplates.js';
import testScoreRoutes from './routes/testScores.js';
import exportRoutes from './routes/exports.js';

const app = express();

// Render sits in front of the app as a reverse proxy, adding its own single hop
// to X-Forwarded-For. Without this, express-rate-limit can't safely tell which
// address in that header is the real client vs. proxy-added, and throws
// ERR_ERL_UNEXPECTED_X_FORWARDED_FOR instead of rate-limiting — which broke real
// WordPress webhook requests hitting /api/webhooks/wordpress in production.
app.set('trust proxy', 1);

app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
// Default 100kb is too small for a CSV/Excel import commit payload (hundreds of rows).
app.use(express.json({ limit: '2mb' }));

// Deliberately fast and dependency-free — this is the one Render's own
// Settings -> Health Check Path should point at. A check that round-trips to
// MongoDB isn't appropriate here: a transient DB blip would make Render think the
// whole service is down and restart it, when the process itself is fine.
app.get('/api/health', (req, res) => ok(res, { status: 'up' }));

// 2026-08-07 — a real dependency check, for manual debugging/monitoring dashboards,
// not for Render's own restart trigger (see the plain /api/health above for why).
// Actually pings MongoDB rather than just reading mongoose.connection.readyState,
// so this catches a genuinely unreachable DB, not just "we connected at some point
// in the past." Returns 503 (not 200) when the DB isn't actually reachable — a
// health check that always says 200 regardless of the DB isn't telling you anything
// useful.
app.get('/api/health/deep', async (req, res) => {
  const checks = { server: 'up' };
  let healthy = true;

  const readyState = mongoose.connection.readyState; // 0=disconnected,1=connected,2=connecting,3=disconnecting
  checks.mongoConnectionState = ['disconnected', 'connected', 'connecting', 'disconnecting'][readyState] || 'unknown';

  try {
    const start = Date.now();
    await mongoose.connection.db.admin().ping();
    checks.mongoPing = 'ok';
    checks.mongoPingMs = Date.now() - start;
  } catch (err) {
    healthy = false;
    checks.mongoPing = 'failed';
    checks.mongoPingError = err.message;
  }

  if (!healthy) return fail(res, 503, 'One or more dependencies are unreachable', checks);
  return ok(res, checks);
});

app.use('/api/auth', authRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/counselors', counselorRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/duplicates', duplicateRoutes);
app.use('/api/config', configRoutes);
app.use('/api/config/tracker-programmes', trackerProgrammeImportRoutes);
app.use('/api/edit-requests', editRequestRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/referrals', referralRoutes);
app.use('/api/comm-templates', commTemplateRoutes);
app.use('/api/testScores', testScoreRoutes);
app.use('/api/exports', exportRoutes);
// WordPress webhook is JSON (we control the bridge plugin payload shape). The Exotel
// calls webhook, added in the telephony phase, must use express.urlencoded() instead —
// see 02_ARCHITECTURE.md rule 11 — and will get its own route-level middleware then.
app.use('/api/webhooks', webhookRoutes);
// Chunk 36b — separate tracker service, own shared secret (TRACKER_API_KEY), see
// ContextForAI/21_TRACKER_INTEGRATION.md.
app.use('/api/webhooks/tracker', trackerWebhookRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
