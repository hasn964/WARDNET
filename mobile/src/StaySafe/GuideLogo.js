// App logo with a placeholder icon when there is no logo or the image fails to load.
import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C } from '../styles';
import { normalizeBaseUrl } from '../api';

// `logo` is either a full http(s) link or a server path such as /api/guides/3/logo/?v=123
export const logoUri = (logo, base) => {
  if (!logo) return null;
  return /^https?:\/\//i.test(logo) ? logo : normalizeBaseUrl(base) + logo;
};

export default function GuideLogo({ logo, base, size = 56 }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [logo]);
  const uri = logoUri(logo, base);
  const box = { width: size, height: size, borderRadius: size * 0.22, backgroundColor: C.inset };
  if (!uri || failed) {
    return (
      <View style={[box, { alignItems: 'center', justifyContent: 'center' }]} accessibilityLabel="App logo placeholder">
        <Ionicons name="apps-outline" size={size * 0.5} color={C.muted} />
      </View>
    );
  }
  return <Image source={{ uri }} style={box} resizeMode="contain" onError={() => setFailed(true)} />;
}
