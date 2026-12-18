// Risk rules for the Permission Checker. Pure functions: no device calls, nothing is changed.
import type { InstalledApp, SpecialAccess } from '../modules/permission-checker';

export type Level = 'high' | 'medium';
export type AppRisk = 'high' | 'check' | 'normal';

/** One risky thing an app has: a granted permission or a special access. */
export type Finding = {
  id: string;        // e.g. "android.permission.READ_SMS" or "special:accessibility"
  group: string;     // i18n key suffix for the group name (pc.group.<group>)
  explain: string;   // i18n key suffix for the one-line explanation (pc.exp.<explain>)
  level: Level;
  special: boolean;
};

// permission short name -> [group, level, explanation key]
const PERMISSION_RULES: Record<string, [string, Level, string]> = {
  // ---- HIGH ----
  READ_SMS: ['sms', 'high', 'readSms'],
  RECEIVE_SMS: ['sms', 'high', 'receiveSms'],
  SEND_SMS: ['sms', 'high', 'sendSms'],
  RECEIVE_MMS: ['sms', 'high', 'receiveSms'],
  RECEIVE_WAP_PUSH: ['sms', 'high', 'receiveSms'],
  READ_CALL_LOG: ['callLog', 'high', 'readCallLog'],
  WRITE_CALL_LOG: ['callLog', 'high', 'writeCallLog'],
  PROCESS_OUTGOING_CALLS: ['callLog', 'high', 'writeCallLog'],
  // ---- MEDIUM ----
  READ_CONTACTS: ['contacts', 'medium', 'readContacts'],
  WRITE_CONTACTS: ['contacts', 'medium', 'writeContacts'],
  GET_ACCOUNTS: ['contacts', 'medium', 'accounts'],
  RECORD_AUDIO: ['microphone', 'medium', 'microphone'],
  CAMERA: ['camera', 'medium', 'camera'],
  ACCESS_FINE_LOCATION: ['location', 'medium', 'fineLocation'],
  ACCESS_COARSE_LOCATION: ['location', 'medium', 'coarseLocation'],
  ACCESS_BACKGROUND_LOCATION: ['location', 'medium', 'backgroundLocation'],
  READ_EXTERNAL_STORAGE: ['storage', 'medium', 'storage'],
  WRITE_EXTERNAL_STORAGE: ['storage', 'medium', 'storage'],
  READ_MEDIA_IMAGES: ['storage', 'medium', 'media'],
  READ_MEDIA_VIDEO: ['storage', 'medium', 'media'],
  READ_MEDIA_AUDIO: ['storage', 'medium', 'media'],
  READ_MEDIA_VISUAL_USER_SELECTED: ['storage', 'medium', 'media'],
  MANAGE_EXTERNAL_STORAGE: ['storage', 'medium', 'allFiles'],
};

const SPECIAL_RULES: Record<SpecialAccess, [string, Level, string]> = {
  accessibility: ['accessibility', 'high', 'accessibility'],
  overlay: ['overlay', 'high', 'overlay'],
  deviceAdmin: ['deviceAdmin', 'high', 'deviceAdmin'],
  notificationListener: ['notificationListener', 'high', 'notificationListener'],
};

const shortName = (perm: string) => perm.replace(/^android\.permission\./, '');

export type Analysis = {
  risk: AppRisk;
  findings: Finding[]; // high first, then medium
  other: string[];     // granted permissions with no rule (shown collapsed, no colour)
};

export function analyzeApp(app: InstalledApp): Analysis {
  const findings: Finding[] = [];

  for (const sp of app.special) {
    const rule = SPECIAL_RULES[sp];
    if (rule) findings.push({ id: `special:${sp}`, group: rule[0], level: rule[1], explain: rule[2], special: true });
  }

  const other: string[] = [];
  for (const perm of app.permissions) {
    const name = shortName(perm);
    if (name === 'SYSTEM_ALERT_WINDOW') continue; // reported through special access ("overlay")
    const rule = PERMISSION_RULES[name];
    if (rule) findings.push({ id: perm, group: rule[0], level: rule[1], explain: rule[2], special: false });
    else other.push(perm);
  }

  findings.sort((a, b) => (a.level === b.level ? 0 : a.level === 'high' ? -1 : 1));
  const risk: AppRisk = findings.some((f) => f.level === 'high') ? 'high' : findings.length ? 'check' : 'normal';
  return { risk, findings, other };
}

export const RISK_ORDER: Record<AppRisk, number> = { high: 0, check: 1, normal: 2 };

/** Distinct group names (e.g. ["sms","camera"]) in risk order, for the short list under an app name. */
export function mainGroups(findings: Finding[]): string[] {
  const seen: string[] = [];
  for (const f of findings) if (!seen.includes(f.group)) seen.push(f.group);
  return seen;
}
