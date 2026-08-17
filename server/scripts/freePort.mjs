import { execSync } from 'node:child_process';

// Runs automatically before `npm run dev` (wired as `predev` in package.json). Kills
// whatever is already listening on PORT so a leftover dev server from an old terminal
// (or a stray test process) can never block a fresh `npm run dev` with EADDRINUSE again.
// Never fatal — if netstat/taskkill aren't available or nothing is listening, this is a
// no-op and `npm run dev` proceeds exactly as before.
const PORT = process.env.PORT || 5000;

let output = '';
try {
  output = execSync('netstat -ano', { encoding: 'utf8' });
} catch {
  process.exit(0);
}

const listenPattern = new RegExp(`^\\s*TCP\\s+\\S*:${PORT}\\s+\\S+\\s+LISTENING\\s+(\\d+)`, 'i');
const pids = new Set();
for (const line of output.split('\n')) {
  const match = line.match(listenPattern);
  if (match) pids.add(match[1]);
}

for (const pid of pids) {
  try {
    execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
    console.log(`[predev] Freed port ${PORT} (killed stale PID ${pid})`);
  } catch {
    // Already gone, or no permission — not fatal, let the server's own bind attempt surface any real issue.
  }
}
