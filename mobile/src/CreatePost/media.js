// Picking, uploading and showing post attachments: photos, GIFs and video.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { fetchPrivateImage, normalizeBaseUrl } from '../api';
import { PhotoCarousel } from '../Photos';
import { radius } from '../theme';
import { C } from '../styles';
import { Text } from '../text';

export const MAX_ATTACHMENTS = 3;
const MB = 1024 * 1024;

// expo-video has native code, so an app build made before it was added does not have it.
let videoLib = null;
try { videoLib = require('expo-video'); } catch { videoLib = null; }

/** Opens the gallery. kind: 'photo' | 'gif' | 'video'. Returns { items } or { errorKey }. */
export async function pickMedia(kind, current) {
  const room = MAX_ATTACHMENTS - current.length;
  if (room <= 0) return { errorKey: 'cp.errFull' };
  if (kind === 'video' && current.some((m) => m.kind === 'video')) return { errorKey: 'cp.errOneVideo' };
  const result = await ImagePicker.launchImageLibraryAsync(
    kind === 'video' ? { mediaTypes: ['videos'] }
      // a GIF must not be re-compressed, or it loses its animation
      : kind === 'gif' ? { mediaTypes: ['images'], quality: 1 }
        : { mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 0.8 });
  if (result.canceled) return { items: [] };
  const assets = result.assets.slice(0, room);
  if (kind === 'gif' && !assets.every((a) => a.mimeType === 'image/gif' || /\.gif$/i.test(a.fileName || a.uri))) return { errorKey: 'cp.errNotGif' };
  if (assets.some((a) => a.fileSize > (kind === 'video' ? 30 : 5) * MB)) return { errorKey: kind === 'video' ? 'cp.errVideoSize' : 'cp.errPhotoSize' };
  return { items: assets.map((asset) => ({ key: `${asset.uri}-${Math.random()}`, kind, asset })) };
}

export async function appendMedia(form, media) {
  for (let i = 0; i < media.length; i++) {
    const { kind, asset } = media[i];
    const ext = kind === 'video' ? 'mp4' : kind === 'gif' ? 'gif' : 'jpg';
    const name = asset.fileName || `attachment_${i}.${ext}`;
    let file;
    if (Platform.OS === 'web') {
      file = asset.file;
      if (!file) { const blob = await (await fetch(asset.uri)).blob(); file = new globalThis.File([blob], name, { type: blob.type }); }
    } else file = new File(asset.uri);
    form.append('images', file, name);
  }
}

function Player({ source, autoPlay }) {
  const player = videoLib.useVideoPlayer(source, (p) => { if (autoPlay) p.play(); });
  return <videoLib.VideoView player={player} nativeControls contentFit="contain" style={{ width: '100%', height: '100%' }} />;
}

const frame = () => ({ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, overflow: 'hidden', backgroundColor: C.inset, alignItems: 'center', justifyContent: 'center' });

function NoPlayer({ label }) {
  return <View style={frame()}>
    <Ionicons name="videocam-outline" size={30} color={C.muted} />
    <Text style={{ color: C.muted, fontSize: 12, marginTop: 6, textAlign: 'center', paddingHorizontal: 16 }}>{label}</Text>
  </View>;
}

/** A video that is still on the phone. */
export function LocalVideo({ uri, t }) {
  if (!videoLib) return <NoPlayer label={t('cp.videoNeedsUpdate')} />;
  return <View style={frame()}><Player source={uri} /></View>;
}

/** A video on the server. Nothing is downloaded until the user taps play. */
function RemoteVideo({ url, base, token, t }) {
  const [wanted, setWanted] = useState(false);
  const [source, setSource] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted) return undefined;
    if (Platform.OS !== 'web') { setSource({ uri: normalizeBaseUrl(base) + url, headers: { Authorization: `Bearer ${token}` } }); return undefined; }
    let live = true, objectUrl = null; // browsers cannot send the login token from a video tag
    fetchPrivateImage(base, url, token).then((blob) => { objectUrl = URL.createObjectURL(blob); if (live) setSource(objectUrl); else URL.revokeObjectURL(objectUrl); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [wanted, url, base, token]);
  if (!videoLib) return <NoPlayer label={t('cp.videoNeedsUpdate')} />;
  if (failed) return <NoPlayer label={t('cp.videoError')} />;
  if (source) return <View style={frame()}><Player source={source} autoPlay /></View>;
  return <Pressable onPress={() => setWanted(true)} accessibilityRole="button" accessibilityLabel={t('cp.play')} style={frame()}>
    {wanted ? <ActivityIndicator color={C.accent} /> : <Ionicons name="play-circle" size={58} color={C.accent} />}
  </Pressable>;
}

/** Attachments of a published post. */
export function PostMedia({ items, base, token, t, flat }) {
  if (!items?.length) return null;
  const pictures = items.filter((x) => x.type !== 'video');
  return <View style={{ marginTop: 10 }}>
    {!!pictures.length && <View style={{ borderRadius: flat ? 0 : radius.md, overflow: 'hidden' }}><PhotoCarousel photos={pictures} base={base} token={token} /></View>}
    {items.filter((x) => x.type === 'video').map((v) => <View key={v.id} style={{ marginTop: pictures.length ? 10 : 0 }}>
      <RemoteVideo url={v.url} base={base} token={token} t={t} />
    </View>)}
  </View>;
}
