// Stay Safe module: hub -> Security Tips | Permissions Checker. Local state, same pattern as the app's other tabs.
import React, { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import StaySafeHub from './StaySafeHub';
import SecurityTips from './SecurityTips';
import PermissionChecker from './PermissionChecker';

export default function StaySafe() {
  const [section, setSection] = useState('hub'); // 'hub' | 'tips' | 'checker'

  // Android back button: sub-screen -> hub (otherwise default behaviour)
  useEffect(() => {
    if (section === 'hub') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setSection('hub'); return true; });
    return () => sub.remove();
  }, [section]);

  if (section === 'tips') return <SecurityTips onBack={() => setSection('hub')} onOpenChecker={() => setSection('checker')} />;
  if (section === 'checker') return <PermissionChecker onBack={() => setSection('hub')} />;
  return <StaySafeHub onOpen={setSection} />;
}
