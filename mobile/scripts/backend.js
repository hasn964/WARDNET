// Starts the FastAPI backend from the project's .venv.
// Usage: node scripts/backend.js [host]      (default host 0.0.0.0, port 8000)
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { REPO_DIR } = require('./network');

function startBackend(host = '0.0.0.0', stdio = 'inherit', port = 8000) {
  const python = path.join(REPO_DIR, '.venv', ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
  if (!fs.existsSync(python)) {
    throw new Error('No Python virtual environment found in .venv. Follow "First-time installation" in REMOTE_DEVELOPMENT.md.');
  }
  return spawn(python, ['-m', 'uvicorn', 'app.main:app', '--host', host, '--port', String(port), '--reload'], {
    cwd: REPO_DIR,
    stdio,
  });
}

/** Stops only the backend we started, including the worker process that --reload creates. */
function stopBackend(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill('SIGINT');
}

module.exports = { startBackend, stopBackend };

if (require.main === module) {
  try {
    startBackend(process.argv[2]).on('exit', (code) => process.exit(code ?? 0));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
