// One launcher for every connection mode. It prints what you need to know, then runs Expo CLI
// in the same terminal so Expo's own QR code and keyboard shortcuts keep working.
//
// Usage: node scripts/dev.js [default|lan|tunnel|tailscale] [--backend] [--dry-run] [any "expo start" option]
const { spawn } = require('child_process');
const path = require('path');
const { lanAddress, tailscaleAddress, userSetting, wardnetAlive } = require('./network');
const { startBackend, stopBackend } = require('./backend');

const MODES = {
  default: 'Normal Expo start (local network)',
  lan: 'LAN - phones on the same Wi-Fi',
  tunnel: 'Tunnel - phones anywhere on the internet',
  tailscale: 'Tailscale - private virtual network',
};

/** Works out the Expo arguments, environment and messages for a mode. Does not start anything. */
function plan(mode, passthrough = [], deps = {}) {
  const { lan = lanAddress, tailscale = tailscaleAddress, setting = userSetting } = deps;
  if (!MODES[mode]) throw new Error(`Unknown mode "${mode}". Use one of: ${Object.keys(MODES).join(', ')}.`);

  const portIndex = passthrough.findIndex((a) => a === '--port' || a === '-p');
  const port = portIndex >= 0 ? Number(passthrough[portIndex + 1]) : 8081;
  const env = {};
  const args = [];
  let ip = null;
  let backendHost = '0.0.0.0';

  if (mode === 'lan') args.push('--lan');
  if (mode === 'default' || mode === 'lan') ip = lan();
  if (mode === 'tailscale') {
    ip = tailscale();
    args.push('--lan');
    env.REACT_NATIVE_PACKAGER_HOSTNAME = ip; // the address Expo puts in the QR code and the app manifest
    backendHost = ip; // the API is reachable only through Tailscale
  }
  if (mode === 'tunnel') {
    // ngrok by default. "--provider expo" uses Expo's own tunnel (needs "npx expo login").
    const i = passthrough.indexOf('--provider');
    const provider = i >= 0 ? passthrough[i + 1] : 'ngrok';
    if (i >= 0) passthrough = [...passthrough.slice(0, i), ...passthrough.slice(i + 2)];
    args.push('--tunnel', provider);
    backendHost = '127.0.0.1'; // only the separate backend tunnel needs to reach it
  }

  // Backend address: an explicit setting always wins; otherwise use this computer's address.
  const own = setting('EXPO_PUBLIC_API_URL');
  let api = own?.value || null;
  let apiSource = own?.source || null;
  if (!api && ip) {
    api = `http://${ip}:8000`;
    apiSource = 'detected automatically';
    env.EXPO_PUBLIC_API_URL = api;
  }

  return {
    mode, port, ip, api, apiSource, env, backendHost,
    args: [...args, ...passthrough],
    server: mode === 'tunnel' ? null : ip && `exp://${ip}:${port}`,
  };
}

function banner(p) {
  const lines = [
    '',
    '──────────────── WardNet development ────────────────',
    `Mode:          ${MODES[p.mode]}`,
    `Dev server:    ${p.server || (p.mode === 'tunnel' ? 'public tunnel address, shown by Expo below' : 'no network found')}`,
    `Network IP:    ${p.ip || '-'}`,
    `Backend API:   ${p.api ? `${p.api}  (${p.apiSource})` : 'not configured'}`,
    '',
    'On the phone:  open Expo Go and scan the QR code below'
      + (p.server ? `,\n               or choose "Enter URL manually" and type ${p.server}` : '.'),
  ];
  if (p.mode === 'tailscale') lines.push('               Tailscale must be ON on the phone, too.');
  if (p.mode === 'tunnel' && !p.api) {
    lines.push('', 'WARNING: the tunnel only carries the app code. Login, feed and uploads need a backend',
      'address that phones can reach. See "Connect to the backend remotely" in REMOTE_DEVELOPMENT.md.');
  }
  lines.push('Stop:          press Ctrl+C', '─────────────────────────────────────────────────────', '');
  return lines.join('\n');
}

const serverRunning = async (port) => {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/status`, { signal: AbortSignal.timeout(1000) });
    return (await res.text()).includes('packager-status:running');
  } catch {
    return false;
  }
};

async function main() {
  const argv = process.argv.slice(2);
  const mode = argv[0] && !argv[0].startsWith('-') ? argv.shift() : 'default';
  const dryRun = argv.includes('--dry-run');
  const withBackend = argv.includes('--backend');
  const p = plan(mode, argv.filter((a) => a !== '--dry-run' && a !== '--backend'));

  console.log(banner(p));
  if (dryRun) {
    console.log(`Would run: expo start ${p.args.join(' ')}`);
    console.log(`Extra environment: ${JSON.stringify(p.env)}`);
    return;
  }
  if (await serverRunning(p.port)) {
    console.warn(`NOTE: a dev server is already running on port ${p.port}. Stop it first (Ctrl+C in its terminal),\n`
      + 'otherwise Expo will offer a different port and the address above will not match.\n');
  }

  let backend = null;
  const local = `http://${p.backendHost === '0.0.0.0' ? '127.0.0.1' : p.backendHost}:8000`;
  if (withBackend) {
    if (await wardnetAlive(local)) console.log(`Backend is already running at ${local}.\n`);
    else {
      backend = startBackend(p.backendHost, ['ignore', 'pipe', 'pipe']);
      for (const stream of [backend.stdout, backend.stderr]) {
        stream.on('data', (d) => process.stdout.write(String(d).replace(/^(?=.)/gm, '[api] ')));
      }
      backend.on('exit', (code) => { if (code) console.error(`[api] Backend stopped with exit code ${code}.`); });
    }
  }

  const cli = path.join(path.dirname(require.resolve('expo/package.json')), 'bin', 'cli');
  const expo = spawn(process.execPath, [cli, 'start', ...p.args], {
    stdio: 'inherit',
    env: { ...process.env, ...p.env },
  });
  process.on('SIGINT', () => {}); // Ctrl+C reaches Expo directly; wait for it to exit, then clean up
  expo.on('exit', (code) => {
    stopBackend(backend);
    process.exit(code ?? 0);
  });

  // Report the backend status once it has had time to start.
  if (p.api) {
    setTimeout(async () => {
      const ok = await wardnetAlive(p.api);
      console.log(ok
        ? `\nBackend check: OK - ${p.api} answers from this computer.`
        : `\nBackend check: FAILED - nothing answers at ${p.api}. Start it with "npm run backend" (or use dev:lan / dev:tailscale).`);
    }, 8000).unref();
  }
}

module.exports = { plan, banner };

if (require.main === module) {
  main().catch((error) => {
    console.error(`\nCannot start: ${error.message}\n`);
    process.exit(1);
  });
}
