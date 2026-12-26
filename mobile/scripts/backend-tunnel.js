// Publishes the local backend (port 8000) on a temporary public HTTPS address with cloudflared.
// Anyone who learns the address can reach the API, so development-only shortcuts must be off.
const { spawn } = require('child_process');
const path = require('path');
const { REPO_DIR, readEnvFile, wardnetAlive } = require('./network');

const env = { ...readEnvFile(path.join(REPO_DIR, '.env')), ...process.env };

async function main() {
  if (/^(1|true|yes|on|t|y)$/i.test(env.OTP_DEV_MODE || '')) {
    throw new Error(
      'Refusing to publish the backend: OTP_DEV_MODE is on in .env, so anyone could register with the code 123456.\n'
      + 'Set OTP_DEV_MODE=false, restart the backend, and run this again.',
    );
  }
  if (!(await wardnetAlive('http://127.0.0.1:8000'))) {
    throw new Error('The backend is not running on http://127.0.0.1:8000. Start it first: npm run backend');
  }

  const child = spawn('cloudflared', ['tunnel', '--url', 'http://127.0.0.1:8000'], { stdio: ['ignore', 'pipe', 'pipe'] });
  child.on('error', () => {
    console.error('cloudflared is not installed. Windows: winget install --id Cloudflare.cloudflared');
    console.error('macOS: brew install cloudflared. Then open a new terminal and try again.');
    process.exit(1);
  });
  let announced = false;
  const watch = (chunk) => {
    process.stdout.write(chunk);
    const url = String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i)?.[0];
    if (url && !announced) {
      announced = true;
      console.log(`\n\nBackend tunnel ready. Put this line in mobile/.env.local, then run "npm run start:tunnel":\n\n  EXPO_PUBLIC_API_URL=${url}\n\nPress Ctrl+C to close the tunnel.\n`);
    }
  };
  child.stdout.on('data', watch);
  child.stderr.on('data', watch);
  child.on('exit', (code) => process.exit(code ?? 0));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
