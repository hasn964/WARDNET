// Admin: create or edit one app guide. Name, logo (paste a link or upload), visibility, and steps
// that can be added, removed and moved up or down. Delete is available when editing.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { C, s } from '../styles';
import { radius } from '../theme';
import { Text, TextInput } from '../text';
import Btn from './Btn';
import GuideLogo from './GuideLogo';

let keySeed = 0;
const blankStep = (title = '', description = '') => ({ key: ++keySeed, title, description });

function confirmDelete(name) {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`Delete the "${name}" guide?`));
  return new Promise((resolve) => Alert.alert('Delete guide', `Delete the "${name}" guide? This cannot be undone.`, [
    { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
    { text: 'Delete', style: 'destructive', onPress: () => resolve(true) },
  ]));
}

export default function GuideForm({ api, base, id, onClose }) {
  const isNew = id === null;
  const [loaded, setLoaded] = useState(isNew);
  const [name, setName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logo, setLogo] = useState(null);        // what users currently see (link or server path)
  const [picked, setPicked] = useState(null);    // new image chosen but not saved yet
  const [active, setActive] = useState(true);
  const [order, setOrder] = useState('0');
  const [steps, setSteps] = useState([blankStep()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [currentId, setCurrentId] = useState(id);

  function fill(g) {
    setName(g.name); setLogoUrl(g.logo_url || ''); setLogo(g.logo); setActive(g.is_active);
    setOrder(String(g.sort_order)); setPicked(null);
    setSteps(g.steps.length ? g.steps.map((x) => blankStep(x.title, x.description || '')) : [blankStep()]);
  }
  useEffect(() => {
    if (isNew) return;
    api(`/api/admin/guides/${id}/`).then((g) => { fill(g); setLoaded(true); }).catch((e) => { setError(e.message); setLoaded(true); });
  }, [api, id, isNew]);

  const patchStep = (key, patch) => setSteps((a) => a.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const moveStep = (i, d) => setSteps((a) => {
    const j = i + d; if (j < 0 || j >= a.length) return a;
    const b = [...a]; [b[i], b[j]] = [b[j], b[i]]; return b;
  });

  async function pickImage() {
    setError('');
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
      if (!r.canceled) setPicked(r.assets[0]);
    } catch (e) { setError(e.message); }
  }

  async function uploadLogo(guideId, asset) {
    const form = new FormData();
    if (Platform.OS === 'web') {
      let file = asset.file;
      if (!file) { const blob = await (await fetch(asset.uri)).blob(); file = new globalThis.File([blob], asset.fileName || 'logo.png', { type: blob.type || 'image/png' }); }
      form.append('logo', file, file.name);
    } else {
      const f = new File(asset.uri);
      if (f.size > 5 * 1024 * 1024) throw new Error('Logo must be 5 MB or smaller');
      form.append('logo', f, asset.fileName || 'logo.png');
    }
    return api(`/api/admin/guides/${guideId}/logo/`, { method: 'POST', body: form, multipart: true });
  }

  async function save() {
    const clean = steps.map((x) => ({ title: x.title.trim(), description: x.description.trim() || null }));
    if (!name.trim()) return setError('Enter the app name.');
    if (!clean.length || clean.some((x) => !x.title)) return setError('Every step needs a title. Remove empty steps.');
    const n = parseInt(order, 10);
    if (Number.isNaN(n)) return setError('Order must be a number.');
    setBusy(true); setError('');
    try {
      const body = { name: name.trim(), logo_url: logoUrl.trim() || null, is_active: active, sort_order: n, steps: clean };
      let saved = currentId == null
        ? await api('/api/admin/guides/', { method: 'POST', body })
        : await api(`/api/admin/guides/${currentId}/`, { method: 'PUT', body });
      setCurrentId(saved.id); // so a failed upload below does not create a duplicate on retry
      if (picked) saved = await uploadLogo(saved.id, picked);
      onClose();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function removeLogo() {
    setBusy(true); setError('');
    try { fill(await api(`/api/admin/guides/${currentId}/logo/`, { method: 'DELETE' })); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function remove() {
    if (!(await confirmDelete(name || 'this'))) return;
    setBusy(true); setError('');
    try { await api(`/api/admin/guides/${currentId}/`, { method: 'DELETE' }); onClose(); }
    catch (e) { setError(e.message); setBusy(false); }
  }

  const backLink = (
    <Pressable onPress={onClose} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', padding: 14, paddingBottom: 0 }}>
      <Ionicons name="chevron-back" size={22} color={C.accent} />
      <Text style={{ color: C.accent, fontWeight: '700', marginHorizontal: 4 }}>Back to list</Text>
    </Pressable>
  );
  if (!loaded) return <View style={s.feed}>{backLink}<ActivityIndicator color={C.accent} style={{ marginTop: 60 }} /></View>;

  const label = (text) => <Text style={s.label}>{text}</Text>;
  const input = (props) => <TextInput style={s.input} placeholderTextColor={C.muted} autoCorrect={false} {...props} />;
  const iconBtn = (icon, onPress, disabled, color = C.accent) => (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6} style={{ padding: 6, opacity: disabled ? 0.3 : 1 }}>
      <Ionicons name={icon} size={20} color={color} />
    </Pressable>
  );
  const previewLogo = picked ? picked.uri : (logoUrl.trim() || logo);

  return (
    <View style={s.feed}>
      {backLink}
      <View style={{ padding: 16, paddingBottom: 0 }}>
        <Text style={s.title}>{currentId == null ? 'New app guide' : 'Edit app guide'}</Text>
      </View>

      <View style={{ paddingHorizontal: 14, paddingBottom: 30 }}>
        {label('APP NAME')}
        {input({ value: name, onChangeText: setName, placeholder: 'Telegram', maxLength: 60 })}

        {label('LOGO')}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <GuideLogo logo={previewLogo} base={base} size={64} />
          <View style={{ flex: 1, marginStart: 12 }}>
            <Btn title={picked ? 'Image chosen (tap to change)' : 'Upload image'} outline onPress={pickImage} disabled={busy} />
          </View>
        </View>
        {label('OR PASTE A LOGO LINK (https://...)')}
        {input({ value: logoUrl, onChangeText: setLogoUrl, placeholder: 'https://example.com/logo.png', autoCapitalize: 'none', keyboardType: 'url' })}
        {currentId != null && !!(logo || logoUrl) && (
          <Pressable onPress={removeLogo} disabled={busy} hitSlop={8} style={{ marginTop: 8 }}>
            <Text style={{ color: C.danger, fontWeight: '700', fontSize: 13 }}>Remove logo</Text>
          </Pressable>
        )}

        {label('POSITION IN LIST (lower number shows first)')}
        {input({ value: order, onChangeText: setOrder, keyboardType: 'numbers-and-punctuation', maxLength: 5 })}

        <Pressable onPress={() => setActive(!active)} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16 }}>
          <Ionicons name={active ? 'checkbox' : 'square-outline'} size={24} color={C.accent} />
          <Text style={{ color: C.text, marginHorizontal: 8 }}>{active ? 'Visible to users' : 'Hidden from users'}</Text>
        </Pressable>

        {label('STEPS (in order)')}
        {steps.map((st, i) => (
          <View key={st.key} style={{ marginTop: 8, padding: 10, backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: radius.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ color: C.accent, fontWeight: '800', width: 22 }}>{i + 1}.</Text>
              <TextInput style={[s.input, { flex: 1 }]} placeholderTextColor={C.muted} placeholder="Step title, e.g. Enable 2FA" maxLength={200}
                value={st.title} onChangeText={(v) => patchStep(st.key, { title: v })} />
            </View>
            <TextInput style={[s.input, s.area, { marginTop: 6, minHeight: 64 }]} placeholderTextColor={C.muted} placeholder="Optional details (where to tap, what to look for)" multiline maxLength={1000}
              value={st.description} onChangeText={(v) => patchStep(st.key, { description: v })} />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              {iconBtn('arrow-up', () => moveStep(i, -1), i === 0)}
              {iconBtn('arrow-down', () => moveStep(i, 1), i === steps.length - 1)}
              {iconBtn('trash-outline', () => setSteps((a) => a.filter((x) => x.key !== st.key)), steps.length === 1, C.danger)}
            </View>
          </View>
        ))}
        <Pressable onPress={() => steps.length < 30 && setSteps((a) => [...a, blankStep()])} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
          <Ionicons name="add-circle-outline" size={22} color={C.accent} />
          <Text style={{ color: C.accent, fontWeight: '700', marginHorizontal: 6 }}>Add step</Text>
        </Pressable>

        {!!error && <Text style={[s.warning, { marginTop: 14 }]}>{error}</Text>}
        <View style={{ marginTop: 16 }}>
          <Btn title={busy ? 'Saving...' : 'Save guide'} onPress={save} disabled={busy} />
          {currentId != null && <Btn title="Delete guide" danger onPress={remove} disabled={busy} style={{ marginTop: 10 }} />}
        </View>
      </View>
    </View>
  );
}
