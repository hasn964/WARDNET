// Run with: npm run test:scripts
const test = require('node:test');
const assert = require('node:assert');
const { plan } = require('./dev');
const { isTailscaleIp, tailscaleAddress } = require('./network');

const deps = { lan: () => '192.168.1.20', tailscale: () => '100.101.102.103', setting: () => null };
const running = JSON.stringify({ BackendState: 'Running', Self: { TailscaleIPs: ['fd7a:115c:a1e0::1', '100.101.102.103'] } });
const adapters = { Tailscale: [{ address: '100.101.102.103', family: 'IPv4' }] };

test('lan mode advertises the LAN address and points the app at it', () => {
  const p = plan('lan', [], deps);
  assert.deepStrictEqual(p.args, ['--lan']);
  assert.strictEqual(p.server, 'exp://192.168.1.20:8081');
  assert.strictEqual(p.env.EXPO_PUBLIC_API_URL, 'http://192.168.1.20:8000');
});

test('tailscale mode overrides the advertised hostname and binds the API to it', () => {
  const p = plan('tailscale', ['--clear'], deps);
  assert.deepStrictEqual(p.args, ['--lan', '--clear']);
  assert.strictEqual(p.env.REACT_NATIVE_PACKAGER_HOSTNAME, '100.101.102.103');
  assert.strictEqual(p.backendHost, '100.101.102.103');
});

test('tunnel mode uses ngrok and never guesses a backend address', () => {
  const p = plan('tunnel', [], deps);
  assert.deepStrictEqual(p.args, ['--tunnel', 'ngrok']);
  assert.strictEqual(p.api, null);
  assert.deepStrictEqual(plan('tunnel', ['--provider', 'expo'], deps).args, ['--tunnel', 'expo']);
});

test('an address you set yourself is never replaced', () => {
  const p = plan('lan', [], { ...deps, setting: () => ({ value: 'https://api.example.com', source: 'mobile/.env.local' }) });
  assert.strictEqual(p.api, 'https://api.example.com');
  assert.strictEqual(p.env.EXPO_PUBLIC_API_URL, undefined);
});

test('only 100.64.0.0/10 counts as a Tailscale address', () => {
  assert.ok(isTailscaleIp('100.64.0.1') && isTailscaleIp('100.127.255.254'));
  assert.ok(!isTailscaleIp('100.128.0.1') && !isTailscaleIp('192.168.0.1'));
});

test('tailscale detection succeeds only when connected and the adapter is up', () => {
  assert.strictEqual(tailscaleAddress({ status: running, interfaces: adapters }), '100.101.102.103');
  assert.throws(() => tailscaleAddress({ status: running, interfaces: {} }), /no network adapter/);
  for (const state of ['NeedsLogin', 'Stopped', 'NoState']) {
    assert.throws(() => tailscaleAddress({ status: JSON.stringify({ BackendState: state }), interfaces: adapters }), /not connected/);
  }
});
