// Stay Safe module: hub -> Security Tips | App Security Guides | Permissions Checker. Local state, same pattern as the app's other tabs.
import React, { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import StaySafeHub from './StaySafeHub';
import SecurityTips from './SecurityTips';
import PermissionChecker from './PermissionChecker';
import AppGuides from './AppGuides';
import AppGuideDetail from './AppGuideDetail';
import AdminGuides from './AdminGuides';

// where the Android back button (and every "Back" link) goes from each screen
const BACK = { tips: 'hub', checker: 'hub', guides: 'hub', guide: 'guides', manage: 'guides' };

export default function StaySafe({ api, base, user }) {
  const [section, setSection] = useState('hub'); // 'hub' | 'tips' | 'checker' | 'guides' | 'guide' | 'manage'
  const [guideId, setGuideId] = useState(null);
  const back = () => setSection(BACK[section] || 'hub');

  useEffect(() => {
    if (section === 'hub') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setSection(BACK[section] || 'hub'); return true; });
    return () => sub.remove();
  }, [section]);

  if (section === 'tips') return <SecurityTips onBack={back} onOpenChecker={() => setSection('checker')} />;
  if (section === 'checker') return <PermissionChecker onBack={back} />;
  if (section === 'guides') {
    return <AppGuides api={api} base={base} isAdmin={user?.role === 'ADMIN'} onBack={back}
      onOpen={(id) => { setGuideId(id); setSection('guide'); }} onManage={() => setSection('manage')} />;
  }
  if (section === 'guide') return <AppGuideDetail api={api} base={base} id={guideId} onBack={back} />;
  if (section === 'manage' && user?.role === 'ADMIN') return <AdminGuides api={api} base={base} onBack={back} />;
  return <StaySafeHub onOpen={setSection} />;
}
