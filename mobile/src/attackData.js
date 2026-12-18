// ─────────────────────────────────────────────────────────────────────────────
// SIMULATED SAMPLE DATA — visual effect only, NOT real attack telemetry.
// Replace this one array (e.g. with a fetch from the API) to show real events.
// Coordinates are [longitude, latitude]; severity: 'HIGH' | 'MEDIUM' | 'LOW' | 'BLOCKED'.
// ─────────────────────────────────────────────────────────────────────────────
export const CITIES = {
  RU: { name: 'Moscow', ll: [37.6, 55.8] },
  IQ: { name: 'Baghdad', ll: [44.4, 33.3] },
  CN: { name: 'Beijing', ll: [116.4, 39.9] },
  DE: { name: 'Berlin', ll: [13.4, 52.5] },
  US: { name: 'New York', ll: [-74.0, 40.7] },
  BR: { name: 'São Paulo', ll: [-46.6, -23.5] },
  NG: { name: 'Lagos', ll: [3.4, 6.5] },
  GB: { name: 'London', ll: [-0.1, 51.5] },
  IN: { name: 'Mumbai', ll: [72.9, 19.1] },
  AU: { name: 'Sydney', ll: [151.2, -33.9] },
  JP: { name: 'Tokyo', ll: [139.7, 35.7] },
  ZA: { name: 'Johannesburg', ll: [28.0, -26.2] },
};

export const ATTACKS = [
  { type: 'SQL INJECTION', from: 'RU', to: 'IQ', severity: 'HIGH' },
  { type: 'PORT SCAN', from: 'CN', to: 'DE', severity: 'MEDIUM' },
  { type: 'BRUTE FORCE', from: 'US', to: 'BR', severity: 'HIGH' },
  { type: 'PHISHING', from: 'NG', to: 'GB', severity: 'LOW' },
  { type: 'DDOS', from: 'IN', to: 'AU', severity: 'BLOCKED' },
  { type: 'MALWARE', from: 'JP', to: 'US', severity: 'MEDIUM' },
  { type: 'XSS', from: 'DE', to: 'ZA', severity: 'BLOCKED' },
  { type: 'RANSOMWARE', from: 'RU', to: 'GB', severity: 'HIGH' },
  { type: 'CREDENTIAL STUFFING', from: 'BR', to: 'JP', severity: 'MEDIUM' },
];
