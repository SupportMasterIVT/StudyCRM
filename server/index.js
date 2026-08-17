import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import app from './app.js';
import { startScheduler } from './jobs/scheduler.js';

async function start() {
  await connectDB();
  startScheduler();
  // Explicit 0.0.0.0 (Node's default anyway) so the API is reachable from other
  // devices on the LAN, not just localhost.
  app.listen(env.port, '0.0.0.0', () => {
    console.log(`API listening on port ${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
