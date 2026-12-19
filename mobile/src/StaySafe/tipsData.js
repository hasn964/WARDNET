// Security tips shown in Stay Safe. Text lives in i18n under `tips.<id>.title` and `tips.<id>.s1..sN`.
// To add a tip: add an entry here and its keys in src/i18n.js (English + Arabic).
// `checker: true` shows a shortcut to the Permissions Checker inside that tip.
export const TIPS = [
  { id: 'update',   icon: 'refresh-circle-outline', steps: 3 },
  { id: 'play',     icon: 'storefront-outline',     steps: 3 },
  { id: 'perms',    icon: 'key-outline',            steps: 3, checker: true },
  { id: 'links',    icon: 'link-outline',           steps: 3 },
  { id: 'lock',     icon: 'lock-closed-outline',    steps: 3 },
  { id: 'protect',  icon: 'shield-checkmark-outline', steps: 3 },
  { id: 'access',   icon: 'accessibility-outline',  steps: 3, checker: true },
  { id: 'otp',      icon: 'chatbox-ellipses-outline', steps: 3 },
];
