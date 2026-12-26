// Network helpers shared by the dev scripts. No third-party packages needed.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MOBILE_DIR = path.resolve(__dirname, '..');
const REPO_DIR = path.resolve(MOBILE_DIR, '..');

/** Same detection Expo CLI uses for LAN mode, so the address we print matches the QR code. */
function lanAddress() {
  try {
    const file = require.resolve('lan-network', { paths: [path.dirname(require.resolve('expo/package.json'))] });
    const found = require(file).lanNetworkSync();
    if (found && !found.internal) return found.address;
  } catch { /* fall through to the simple search below */ }
  for (const list of Object.values(os.networkInterfaces())) {
    const hit = (list || []).find((i) => i.family === 'IPv4' && !i.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address));
    if (hit) return hit.address;
  }
  return null;
}

/** Tailscale hands out addresses from 100.64.0.0/10. */
function isTailscaleIp(ip) {
  const [a, b] = String(ip).split('.').map(Number);
  return a === 100 && b >= 64 && b <= 127;
}

function tailscaleCandidates() {
  if (process.env.TAILSCALE_BIN) return [process.env.TAILSCALE_BIN];
  const list = ['tailscale'];
  if (process.platform === 'win32') {
    list.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Tailscale', 'tailscale.exe'));
  } else if (process.platform === 'darwin') {
    list.push('/Applications/Tailscale.app/Contents/MacOS/Tailscale', '/usr/local/bin/tailscale', '/opt/homebrew/bin/tailscale');
  } else {
    list.push('/usr/bin/tailscale', '/usr/local/bin/tailscale');
  }
  return list;
}

function runTailscaleStatus() {
  for (const bin of tailscaleCandidates()) {
    try {
      // A .js override is run with Node (used to simulate Tailscale states when testing).
      const [cmd, pre] = bin.endsWith('.js') ? [process.execPath, [bin]] : [bin, []];
      return execFileSync(cmd, [...pre, 'status', '--json'], { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      if (error.code === 'ENOENT') continue; // not at this location, try the next one
      if (error.stdout && error.stdout.trim().startsWith('{')) return error.stdout; // non-zero exit, but usable
      throw new Error(
        `Tailscale is installed but did not answer: ${(error.stderr || error.message).trim()}\n`
        + 'Open the Tailscale app, sign in and connect, then run the command again.',
      );
    }
  }
  throw new Error(
    'Tailscale is not installed (or the "tailscale" command was not found).\n'
    + 'Install it from https://tailscale.com/download, sign in, and run the command again.',
  );
}

/** Returns this computer's Tailscale IPv4 address, or throws an error that says what to do. */
function tailscaleAddress({ status = runTailscaleStatus(), interfaces = os.networkInterfaces() } = {}) {
  let data;
  try { data = JSON.parse(status); } catch { throw new Error('Could not read the output of "tailscale status --json".'); }

  const state = data.BackendState;
  if (state !== 'Running') {
    const advice = {
      NeedsLogin: 'You are signed out. Open the Tailscale app (or run "tailscale up") and sign in.',
      NeedsMachineAuth: 'This computer is waiting for approval in the Tailscale admin console.',
      Stopped: 'Tailscale is disconnected. Click "Connect" in the Tailscale app (or run "tailscale up").',
      NoState: 'Tailscale is not signed in or its service has not finished starting. Open the Tailscale app and sign in.',
      Starting: 'Tailscale is still starting. Wait a few seconds and try again.',
    }[state] || 'Open the Tailscale app and connect.';
    throw new Error(`Tailscale is not connected (state: ${state || 'unknown'}).\n${advice}`);
  }

  const ip = (data.Self?.TailscaleIPs || []).find(isTailscaleIp);
  if (!ip) throw new Error('Tailscale is connected but this computer has no Tailscale IPv4 address.');

  const active = Object.values(interfaces).some((list) => (list || []).some((i) => i.address === ip));
  if (!active) {
    throw new Error(`Tailscale reports ${ip}, but no network adapter on this computer has that address. Disconnect and reconnect Tailscale.`);
  }
  return ip;
}

/** Minimal .env reader: only used to look at a few plain KEY=value settings. */
function readEnvFile(file) {
  const out = {};
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return out; }
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2').replace(/\s+#.*$/, '');
  }
  return out;
}

/** A value the developer set on purpose: the terminal wins, then the mobile/.env* files (Expo's order). */
function userSetting(name, dir = MOBILE_DIR) {
  if (process.env[name]) return { value: process.env[name], source: 'your terminal' };
  for (const file of ['.env.development.local', '.env.local', '.env.development', '.env']) {
    const value = readEnvFile(path.join(dir, file))[name];
    if (value) return { value, source: `mobile/${file}` };
  }
  return null;
}

/** True when a WardNet API answers on this address. */
async function wardnetAlive(base, ms = 3000) {
  try {
    const res = await fetch(`${base.replace(/\/+$/, '')}/health`, { signal: AbortSignal.timeout(ms) });
    return (await res.json()).service === 'WardNet';
  } catch {
    return false;
  }
}

module.exports = { MOBILE_DIR, REPO_DIR, lanAddress, isTailscaleIp, tailscaleAddress, readEnvFile, userSetting, wardnetAlive };
