import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, Easing, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share,
  StatusBar, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C, s } from './src/styles';
import { TAB_BAR_SPACE, palettes } from './src/theme';
import { Text, TextInput } from './src/text';
import { PrefsProvider, getPref, setPref, usePrefs } from './src/prefs';
import PillTabBar from './src/PillTabBar';
import ExploreScreen from './src/Explore';
import CreateReport from './src/CreateReport';
import PhoneVerify from './src/PhoneVerify';
import SocialFeed, { MyPageButton } from './src/Social';
import SettingsScreen, { Avatar, ProfileScreen } from './src/Settings';
import { FadeIn, NATIVE, ScalePress, ScreenFade, SlideIn, smooth, stagger } from './src/motion';
import { DEFAULT_API_URL, discoverServer, keys, loadSetting, saveSetting, request, fetchPrivateImage, normalizeBaseUrl } from './src/api';

const LEVELS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const NAV = [
  {key:'feed',     icon:'home-outline',          activeIcon:'home'},
  {key:'search',   icon:'search-outline',        activeIcon:'search'},
  {key:'create',   icon:'add-circle-outline',    activeIcon:'add-circle'},
  {key:'profile',  icon:'person-outline',        activeIcon:'person'},
  {key:'settings', icon:'settings-outline',      activeIcon:'settings'},
];
const ADMIN_ROUTE = {key:'admin', icon:'shield-outline', activeIcon:'shield'};
const dateText = (iso) => (iso ? new Date(iso).toLocaleDateString() : '');

function Action({ title, onPress, outline = false, disabled = false, danger = false, style }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[s.button, outline && s.outline, danger && { backgroundColor: C.wine }, disabled && {opacity:0.5}, style]}>
    <Text style={[s.buttonText, outline && s.outlineText, danger && {color:C.peach}]}>{title}</Text>
    <Ionicons name="arrow-forward" size={20} color={outline?C.red:danger?C.peach:C.onRed}/>
  </Pressable>;
}
function Field({label, value, setValue, placeholder, secure = false, multiline = false, keyboardType}) {
  return <View><Text style={s.label}>{label}</Text><TextInput
    style={[s.input, multiline && s.area]} placeholder={placeholder} placeholderTextColor={C.muted}
    value={value} onChangeText={setValue} secureTextEntry={secure} multiline={multiline}
    keyboardType={keyboardType} maxFontSizeMultiplier={1.2} autoCorrect={false} autoCapitalize="none" /></View>;
}
// Password strength: 0 (empty) to 4 (strong), based on length, character variety and common patterns
function passwordScore(pw) {
  if (!pw) return 0;
  let points = 0;
  if (pw.length >= 8) points += 1;
  if (pw.length >= 12) points += 1;
  if (pw.length >= 16) points += 1;
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  points += kinds - 1; // 0..3
  if (/^(.)\1+$/.test(pw) || /(password|qwerty|123456|abcdef|letmein|admin|wardnet)/i.test(pw)) points -= 3;
  if (new Set(pw).size < 5) points -= 1;
  if (pw.length < 8) return 1;
  return Math.max(1, Math.min(4, Math.ceil(points / 1.5)));
}
function StrengthBar({password}) {
  const {t}=usePrefs();
  if (!password) return null;
  const score=passwordScore(password);
  const color=score<=1?'#E5484D':score===2?'#E5A13A':score===3?'#4FA3FF':'#2FBF71';
  return <View style={{marginTop:2,marginBottom:6}}>
    <View style={{flexDirection:'row'}}>
      {[1,2,3,4].map(i=><View key={i} style={{flex:1,height:5,borderRadius:3,marginRight:i<4?4:0,backgroundColor:i<=score?color:C.line}}/>)}
    </View>
    <View style={[s.between,{marginTop:4}]}>
      <Text style={s.small}>{t('pw.label')}</Text>
      <Text style={[s.small,{color,fontWeight:'700'}]}>{t(`pw.${score}`)}</Text>
    </View>
    {score<3&&<Text style={[s.muted,{marginTop:2}]}>{t('pw.hint')}</Text>}
  </View>;
}
function ErrorMessage({message}) { return message ? <Text style={s.warning}>{message}</Text> : null; }
function Badge({text}) { return <View style={s.badge}><Text style={s.badgeText}>{text}</Text></View>; }
function Empty({title, subtitle}) { return <View style={{alignItems:'center', padding:30}}><Text style={s.strong}>{title}</Text><Text style={[s.muted,{textAlign:'center',marginTop:8}]}>{subtitle}</Text></View>; }
// WardNet logo: a pixel-art shield with a check mark (same artwork as assets/logo.svg)
const SHIELD=[[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5], [6, 5], [7, 5], [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 6], [7, 6], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [3, 8], [4, 8], [5, 8], [4, 9]];
const SHIELD_CHECK=[[2, 4], [3, 5], [4, 4], [5, 3], [6, 2]];
function Logo({size=34}) {
  const px=size/10;
  return <View accessibilityLabel="WardNet" style={{width:px*9,height:size}}>
    {SHIELD.map(([x,y])=><View key={x+'-'+y} style={{position:'absolute',left:x*px,top:y*px,width:px+0.5,height:px+0.5,
      backgroundColor:SHIELD_CHECK.some(([a,b])=>a===x&&b===y)?C.text:C.red}}/>)}
  </View>;
}
// Pixel-art verified seal: a solid blue octagon badge with a pixel check mark cut into it
const GRID=11;
const SEAL=[];
for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){const dx=Math.abs(x-5),dy=Math.abs(y-5);if(dx+dy<=7)SEAL.push([x,y]);}
const CHECK=[[4,0],[3,1],[0,2],[2,2],[1,3]].map(([x,y])=>[x+3,y+3]);
function PixelCheck({px=2}) {
  const size=GRID*px;
  const isCheck=(x,y)=>CHECK.some(([a,b])=>a===x&&b===y);
  return <View accessibilityLabel="Verified" style={{width:size,height:size}}>
    {SEAL.map(([x,y])=><View key={x+'-'+y} style={{position:'absolute',left:x*px,top:y*px,width:px,height:px,backgroundColor:isCheck(x,y)?C.onRed:C.red}}/>)}
  </View>;
}
function Backdrop() {
  const ring={position:'absolute',borderWidth:1,borderColor:C.red,opacity:0.7};
  const fill={position:'absolute',backgroundColor:C.red,opacity:0.2};
  return <View pointerEvents="none" style={{position:'absolute',top:0,left:0,right:0,bottom:0,overflow:'hidden'}}>
    <View style={[fill,{width:300,height:300,borderRadius:150,top:-130,left:-110}]}/>
    <View style={[fill,{width:240,height:240,borderRadius:120,top:120,right:-120}]}/>
    <View style={[ring,{width:210,height:210,borderRadius:105,top:20,right:-40}]}/>
    <View style={[ring,{width:150,height:150,borderRadius:75,bottom:150,left:-60}]}/>
  </View>;
}
function Panel({children, style}) { return <View style={[s.panel, style]}>{children}</View>; }
function Selector({values, selected, onSelect}) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0}} contentContainerStyle={{paddingVertical:8, paddingRight:10}}>
    {values.map(item=><Pressable key={item} onPress={()=>onSelect(item)} style={[s.chip, item===selected && s.chipSelected]}>
      <Text style={[s.chipLabel,item===selected && s.chipLabelSelected]}>{item.toUpperCase()}</Text>
    </Pressable>)}
  </ScrollView>;
}
function CardHeader({avatar='W', name, subtitle, right, hideName=false}) {
  return <View style={[s.between,{paddingHorizontal:12,paddingVertical:10}]}><View style={[s.row,{flex:1}]}>
    <View style={s.ring}><View style={s.avatar}><Text style={s.avatarText}>{avatar}</Text></View></View>
    <View style={{flex:1}}>{!hideName&&<Text style={s.strong} numberOfLines={1}>{name}</Text>}<Text style={s.muted} numberOfLines={1}>{subtitle}</Text></View>
  </View>{right}</View>;
}
function PostActions({detail, onDetails}) {
  const {t}=usePrefs();
  return <View style={[s.between,{paddingHorizontal:15,paddingVertical:11,borderTopWidth:1,borderTopColor:C.line}]}>
    <Text style={s.muted}>{detail}</Text><Pressable onPress={onDetails}><Text style={[s.strong,{fontSize:13,color:C.peach}]}>{t('mine.viewDetails')}  ›</Text></Pressable>
  </View>;
}
function IconAction({name,label,onPress}) {
  return <ScalePress onPress={onPress} scaleTo={0.78} accessibilityLabel={label} style={{marginRight:16}}>
    <Ionicons name={name} size={25} color={C.text}/></ScalePress>;
}
// Instagram-sized post: header, square media, action row, caption, date
function AlertCard({item}) {
  const {t}=usePrefs();
  const [expanded,setExpanded] = useState(false);
  const toggle=()=>{smooth();setExpanded(v=>!v);};
  const share=()=>Share.share({message:`WardNet — ${t('feed.verifiedAlert')}: ${item.title}\n${item.target}\n\n${item.description}`}).catch(()=>{});
  return <View style={s.post}><CardHeader hideName avatar="!" name="wardnet.security" subtitle={`${item.platform?t(`platform.${item.platform}`):'ALERT'} · ${t('feed.verifiedAlert')}`}
    right={<Badge text={item.threat_level}/>}/>
    <View style={[s.deepCard,{aspectRatio:1,justifyContent:'flex-end'}]}>
      <Ionicons name="warning" size={230} color="rgba(61,139,255,0.10)" style={{position:'absolute',right:-40,top:-30}}/>
      <View style={{position:'absolute',top:-60,right:-60,width:190,height:190,borderRadius:95,backgroundColor:'rgba(45,123,255,0.22)'}}/>
      <Text style={[s.eyebrow,{color:C.peach,marginBottom:8}]}>{t('feed.official')}</Text>
      <View style={{height:1,backgroundColor:C.onDeep,opacity:0.4,marginBottom:12}}/>
      <Text style={{color:C.onDeep,fontSize:24,fontWeight:'600',lineHeight:31}} numberOfLines={4}>{item.title}</Text>
    </View>
    <View style={[s.row,{paddingHorizontal:12,paddingTop:10}]}>
      <IconAction name={expanded?'chevron-up-circle-outline':'information-circle-outline'} label={t('feed.details')} onPress={toggle}/>
      <IconAction name="paper-plane-outline" label={t('feed.share')} onPress={share}/>
      <View style={{flex:1}}/><Ionicons name="people-outline" size={15} color={C.muted}/>
      <Text style={[s.small,{marginLeft:5}]}>{t('feed.linked',{n:item.reports_count})}</Text>
    </View>
    <Pressable onPress={toggle} style={{paddingHorizontal:14,paddingTop:8}}>
      <Text style={s.text} numberOfLines={expanded?undefined:2}><Text style={s.strong}>{item.target}  </Text>{item.description}</Text>
      {!expanded&&<Text style={[s.muted,{marginTop:2}]}>{t('feed.more')}</Text>}
      <Text style={[s.small,{marginTop:6,fontSize:10,letterSpacing:0.5}]}>{item.created_at?dateText(item.created_at).toUpperCase():t('feed.byAdmins')}</Text>
    </Pressable>
  </View>;
}
// Public card for an admin-verified user report (no reporter identity or evidence is shown)
function VerifiedReportCard({item}) {
  const {t}=usePrefs();
  const [expanded,setExpanded]=useState(false);
  return <View style={s.post}><CardHeader hideName avatar={(item.platform||'R')[0].toUpperCase()} name={item.target}
      subtitle={`${item.platform?t(`platform.${item.platform}`):''} · ${item.scam_type}`}
      right={<PixelCheck/>}/>
    <Pressable onPress={()=>{smooth();setExpanded(v=>!v);}} style={[s.deepCard,{marginTop:2}]}>
      <Text style={{color:C.onDeep,fontSize:18,fontWeight:'600',marginBottom:6}} numberOfLines={2}>{item.target}</Text>
      <Text style={s.onDeepText} numberOfLines={expanded?undefined:5}>{item.description}</Text>
      <Text style={[s.onDeepText,{fontSize:10,opacity:0.6,marginTop:10,letterSpacing:0.5}]}>{item.created_at?dateText(item.created_at).toUpperCase():''}</Text>
    </Pressable>
  </View>;
}
function PrivatePhoto({base,token,url}) {
  const {t}=usePrefs();
  const [src,setSrc]=useState(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(!url||!token) return;
    let live = true;
    let objectUrl = null;
    if(Platform.OS === 'web') {
      fetchPrivateImage(base,url,token).then(blob=>{
        objectUrl=URL.createObjectURL(blob);if(live)setSrc(objectUrl);else URL.revokeObjectURL(objectUrl);
      }).catch(()=>{if(live)setError(true);});
    } else {
      setSrc({uri:normalizeBaseUrl(base)+url,headers:{Authorization:`Bearer ${token}`}});
    }
    return ()=>{ live=false; if(objectUrl) URL.revokeObjectURL(objectUrl); };
  },[base,token,url]);
  return <View style={{width:'33.33%',padding:2}}>{src
    ? <Image source={typeof src==='string'?{uri:src}:src} resizeMode="cover" style={{height:100,width:'100%',backgroundColor:C.line,borderRadius:10}} />
    : <View style={{height:100,backgroundColor:C.line,borderRadius:10,justifyContent:'center',alignItems:'center'}}><Text style={s.muted}>{error?t('mine.imgError'):t('mine.loading')}</Text></View>}
  </View>;
}
function ReportCard({item,base,token,admin=false,onSelect}) {
  const {t}=usePrefs();
  const [expanded,setExpanded]=useState(false);
  const statusColor = item.status==='VERIFIED'?C.peach:item.status==='REJECTED'?C.red:C.muted;
  return <View style={s.post}><CardHeader avatar={(item.platform||'R')[0].toUpperCase()}
      name={admin?t('mine.reportNo',{id:item.id}):t('mine.myReport')} subtitle={`${item.platform?t(`platform.${item.platform}`):''} · ${item.scam_type}`}
      right={item.status==='VERIFIED'?<PixelCheck/>:<Text style={{color:statusColor,fontSize:12,fontWeight:'800'}}>{t(`status.${item.status}`)}</Text>}/>
    {!!item.screenshots?.length && <View style={{flexDirection:'row',flexWrap:'wrap',marginHorizontal:5}}>
      {item.screenshots.map(photo=><PrivatePhoto key={photo.id} base={base} token={token} url={photo.url}/>)}</View>}
    <View style={{padding:15}}><Text style={s.strong}>{item.target}</Text>
      <Text style={[s.text,{marginTop:8}]} numberOfLines={expanded?undefined:4}>{item.description}</Text>
      {!!item.priority && <Text style={[s.muted,{marginTop:9}]}>{t('mine.priority')}: {item.priority.label} · {item.priority.independent_reporters} {t('mine.reporters')}</Text>}
      {!!item.admin_note && <Text style={[s.muted,{marginTop:8}]}>{t('mine.adminNote')}: {item.admin_note}</Text>}
    </View><PostActions detail={`${t('mine.reportNo',{id:item.id})}${item.created_at?' · '+dateText(item.created_at):''}`}
      onDetails={()=>{if(admin)onSelect?.(item);else{smooth();setExpanded(v=>!v);}}}/></View>;
}
function LoginScreen({api, online, onRetry, onLogin}) {
  const {t}=usePrefs();
  const [mode,setMode]=useState('login'); const [name,setName]=useState(''); const [phone,setPhone]=useState(''); const [confirm,setConfirm]=useState(''); const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [verifying,setVerifying]=useState(false);
  async function submit(verified){ setError('');
    if(mode==='register'&&!verified){
      if(name.trim().length<3){setError(t('login.shortName'));return;}
      if(password!==confirm){setError(t('login.mismatch'));return;}
      setVerifying(true);return; // phone verification comes next; it calls submit({phone,token})
    }
    setBusy(true);try {
    const path=mode==='login'?'/api/auth/login/':'/api/auth/register/';
    const body=mode==='login'?{username:name,password}:{username:name,phone:verified.phone,phone_token:verified.token,password};
    await onLogin(await api(path,{method:'POST',body}));
  }catch(e){setError(e.message);}finally{setBusy(false);} }
  if(verifying) return <PhoneVerify api={api} initialPhone={phone}
    onCancel={()=>setVerifying(false)}
    onVerified={(p,token)=>{setPhone(p);setVerifying(false);submit({phone:p,token});}}/>;
  return <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'center',alignItems:'center',padding:16}} keyboardShouldPersistTaps="handled">
    <FadeIn style={{width:'100%',maxWidth:420}}><Panel style={{width:'100%',maxWidth:420,marginHorizontal:0}}><View style={{padding:18}}>
      <Text style={[s.brand,{textAlign:'center',fontSize:30}]}>Ward<Text style={{color:C.peach}}>Net</Text></Text>
      <Text style={[s.muted,{textAlign:'center',marginBottom:12}]}>{t('tagline')}</Text>
      <SlideIn key={mode} dir={mode==='login'?-1:1}>
      <Text style={[s.title,{fontSize:16,textAlign:'center'}]}>{mode==='login'?t('login.signIn'):t('login.createTitle')}</Text>
      <Field label={t('login.username')} value={name} setValue={setName} placeholder="username" />
      <Field label={t('login.password')} value={password} setValue={setPassword} placeholder="••••••••" secure/>
      {mode==='register' && <StrengthBar password={password}/>}
      {mode==='register' && <Field label={t('login.confirm')} value={confirm} setValue={setConfirm} placeholder="••••••••" secure/>}
      <ErrorMessage message={error}/><Action title={busy?t('login.connecting'):mode==='login'?t('login.login'):t('login.registerNext')} onPress={()=>submit()} disabled={busy}/>
      <Action outline title={mode==='login'?t('login.createAccount'):t('login.haveAccount')} onPress={()=>{setError('');setMode(v=>v==='login'?'register':'login');}} />
      </SlideIn>
      {online===false&&<FadeIn style={[s.row,{justifyContent:'center',marginTop:14}]}>
        <Ionicons name="cloud-offline-outline" size={15} color={C.muted}/>
        <Text style={[s.muted,{marginLeft:6}]}>{t('login.offline')} </Text>
        <Pressable onPress={onRetry} hitSlop={8}><Text style={[s.strong,{color:C.peach,fontSize:12}]}>{t('login.retry')}</Text></Pressable>
      </FadeIn>}
    </View></Panel></FadeIn>
  </ScrollView>;
}
function FeedScreen({api}) {
  const {t}=usePrefs();
  const [items,setItems]=useState([]); const [loading,setLoading]=useState(true); const [error,setError]=useState('');
  const load=useCallback(async()=>{setLoading(true);setError('');try{
      const [alerts,reports]=await Promise.all([api('/api/alerts/'),api('/api/feed/').catch(()=>[])]);
      const all=[...alerts.map(a=>({...a,_kind:'alert'})),...reports.map(r=>({...r,_kind:'report'}))];
      all.sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));
      setItems(all);}
    catch(e){setError(e.message);}finally{setLoading(false);}},[api]);
  useEffect(()=>{load();},[load]);
  return <View style={s.feed}>
    <ErrorMessage message={error}/>{loading?<ActivityIndicator color={C.peach} style={{marginTop:30}}/>:items.length?items.map((a,i)=><FadeIn key={a._kind+a.id} delay={stagger(i)}>{a._kind==='alert'?<AlertCard item={a}/>:<VerifiedReportCard item={a}/>}</FadeIn>)
      :<Panel><Empty title={t('feed.empty')} subtitle={t('feed.emptySub')}/></Panel>}
    <Action outline title={t('feed.refresh')} style={{marginHorizontal:15,marginVertical:16}} onPress={load}/>
  </View>;
}
function MyReportsScreen({api,base,token}) {
  const {t}=usePrefs();
  const [items,setItems]=useState([]);const [error,setError]=useState('');const [loading,setLoading]=useState(true);
  const load=useCallback(async()=>{setLoading(true);setError('');try{setItems(await api('/api/reports/me/'));}catch(e){setError(e.message);}finally{setLoading(false);}},[api]);
  useEffect(()=>{load();},[load]);
  return <View style={s.feed}><View style={{padding:16}}><Text style={s.title}>{t('mine.title')}</Text><Text style={s.muted}>{t('mine.note')}</Text></View>
    <ErrorMessage message={error}/>{loading?<ActivityIndicator color={C.peach}/>:items.length?items.map((item,i)=><FadeIn key={item.id} delay={stagger(i)}><ReportCard item={item} base={base} token={token}/></FadeIn>)
      :<Panel><Empty title={t('mine.empty')} subtitle={t('mine.emptySub')}/></Panel>}
    <Action outline style={{marginHorizontal:15}} title={t('mine.refresh')} onPress={load}/>
  </View>;
}
function AdminScreen({api,base,token}) {
  const [filter,setFilter]=useState('PENDING');const [items,setItems]=useState([]);const [selected,setSelected]=useState(null);
  const [reason,setReason]=useState('');const [title,setTitle]=useState('');const [body,setBody]=useState('');
  const [level,setLevel]=useState('MEDIUM');const [reportIds,setReportIds]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const load=useCallback(async()=>{setBusy(true);setError('');try{const data=await api(`/api/admin/reports/?status=${filter}&limit=100`);setItems(data.items||[]);}catch(e){setError(e.message);}finally{setBusy(false);}},[api,filter]);
  useEffect(()=>{load();},[load]);
  async function decide(status){if(!selected||reason.trim().length<10){setError('Enter a review reason of at least 10 characters.');return;}
    setBusy(true);setError('');try{await api(`/api/admin/reports/${selected.id}/`,{method:'PATCH',body:{status,reason:reason.trim()}});setSelected(null);setReason('');await load();}
    catch(e){setError(e.message);}finally{setBusy(false);}}
  async function publish(){const ids=[...new Set(reportIds.split(',').map(x=>Number(x.trim())).filter(x=>Number.isInteger(x)&&x>0))];
    if(!ids.length){setError('Enter at least one VERIFIED report ID.');return;}
    setBusy(true);setError('');try{await api('/api/admin/alerts/',{method:'POST',body:{title,description:body,threat_level:level,report_ids:ids}});setTitle('');setBody('');setReportIds('');if(Platform.OS!=='web')Alert.alert('Published','Official alert created.');else setError('Alert published successfully.');}
    catch(e){setError(e.message);}finally{setBusy(false);}}
  return <View style={s.feed}><View style={{padding:16}}><Text style={s.title}>Admin dashboard</Text><Text style={s.muted}>Review evidence independently before verifying. Only verified reports may be linked to alerts.</Text></View>
    <Panel><View style={s.panelContent}><Text style={s.strong}>Review queue</Text><Selector values={['PENDING','VERIFIED','REJECTED','ALL']} selected={filter} onSelect={v=>{setSelected(null);setFilter(v);}}/>
      <Action outline title="Refresh queue" onPress={load}/><ErrorMessage message={error}/>{busy&&<ActivityIndicator color={C.peach}/>}</View></Panel>
    {selected?<Panel><View style={s.panelContent}><Action outline title="← Back to queue" onPress={()=>setSelected(null)}/>
      <ReportCard item={selected} base={base} token={token} admin onSelect={()=>{}}/>
      {selected.status==='PENDING' && <><Field label="Review reason (10+ characters)" value={reason} setValue={setReason} multiline placeholder="Describe your evidence check"/>
        <Action title="Verify report" disabled={busy} onPress={()=>decide('VERIFIED')}/><Action title="Reject report" danger disabled={busy} onPress={()=>decide('REJECTED')}/></>}</View></Panel>
      :items.length?items.map(item=><ReportCard key={item.id} item={item} base={base} token={token} admin onSelect={r=>{setSelected(r);setReason('');setReportIds(String(r.id));}}/>):!busy?<Panel><Empty title="Empty queue" subtitle="No reports match this filter."/></Panel>:null}
    <Panel><View style={s.panelContent}><Text style={s.title}>Publish official alert</Text>
      <Field label="Verified report IDs (comma-separated)" value={reportIds} setValue={setReportIds} placeholder="12, 15"/>
      <Field label="Alert title" value={title} setValue={setTitle} placeholder="Confirmed scam warning"/>
      <Field label="Description" value={body} setValue={setBody} placeholder="What did you verify?" multiline/>
      <Text style={s.label}>Threat level</Text><Selector values={LEVELS} selected={level} onSelect={setLevel}/>
      <Action title="Publish alert" disabled={busy} onPress={publish}/></View></Panel>
  </View>;
}

/** Fades the old background colour away when dark/light mode changes, so the switch is smooth. */
function useThemeVeil(mode) {
  const fade = useRef(new Animated.Value(0)).current;
  const prev = useRef(mode);
  const [veil, setVeil] = useState(null);
  useLayoutEffect(() => {
    if (prev.current === mode) return;
    setVeil(palettes[prev.current].ink);
    prev.current = mode;
    fade.setValue(0.92);
    Animated.timing(fade, { toValue: 0, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE })
      .start(() => setVeil(null));
  }, [mode, fade]);
  return veil ? <Animated.View pointerEvents="none" style={{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:veil,opacity:fade}}/> : null;
}

const avatarKey = (u) => `avatar_${String(u?.id ?? u?.username ?? 'me').replace(/[^A-Za-z0-9._-]/g, '_')}`;

function MainApp(){
  const {mode,t}=usePrefs();
  const veil=useThemeVeil(mode);
  const {width}=useWindowDimensions();const wide=width>=900;
  const [base,setBase]=useState(DEFAULT_API_URL);const [token,setToken]=useState(null);const [user,setUser]=useState(null);
  const [page,setPage]=useState('feed');const [booting,setBooting]=useState(true);
  const [visited,setVisited]=useState(['feed']);const [mineKey,setMineKey]=useState(0);
  const [avatar,setAvatarState]=useState(null);
  useEffect(()=>{setVisited(v=>v.includes(page)?v:[...v,page]);},[page]);
  useEffect(()=>{if(!user){setAvatarState(null);return;}getPref(avatarKey(user)).then(v=>setAvatarState(v||null));},[user]);
  const setAvatar=useCallback((uri)=>{smooth();setAvatarState(uri);setPref(avatarKey(user),uri);},[user]);
  const [keyboardOpen,setKeyboardOpen]=useState(false);
  useEffect(()=>{const show=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillShow':'keyboardDidShow',()=>setKeyboardOpen(true));
    const hide=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillHide':'keyboardDidHide',()=>setKeyboardOpen(false));
    return ()=>{show.remove();hide.remove();};},[]);
  const [online,setOnline]=useState(null); // null = searching, true/false = result
  const connect=useCallback(async()=>{setOnline(null);const found=await discoverServer();if(found)setBase(found);setOnline(!!found);return found;},[]);
  // Every request: if the server can't be reached (no HTTP status), find it again and retry once.
  const api=useCallback(async(path,options={})=>{
    const opts={...options,token:options.token??token};
    try{return await request(base,path,opts);}
    catch(e){
      if(e.status)throw e;
      const next=await connect();
      if(!next)throw new Error("Can't reach the WardNet server. Make sure it is running and your phone is on the same Wi-Fi.");
      return request(next,path,opts);
    }
  },[base,token,connect]);
  useEffect(()=>{(async()=>{try{const found=await connect();const savedToken=await loadSetting(keys.TOKEN_KEY);
    if(found&&savedToken){try{const profile=await request(found,'/api/profile/',{token:savedToken});setToken(savedToken);setUser(profile);}
      catch(e){if(e.status)await saveSetting(keys.TOKEN_KEY,null);}}
  }catch(e){console.warn('WardNet startup',e);}finally{setBooting(false);}})();},[connect]);
  async function onLogin(auth){await saveSetting(keys.TOKEN_KEY,auth.access_token);setToken(auth.access_token);setUser(auth.user);setPage('feed');}
  async function logout(){await saveSetting(keys.TOKEN_KEY,null);setToken(null);setUser(null);setPage('feed');setVisited(['feed']);}
  const routes=[...NAV,...(user?.role==='ADMIN'?[ADMIN_ROUTE]:[])].map(r=>({...r,label:t(`nav.${r.key}`)}));

  function renderPage(key){
    switch(key){
      case 'feed': return <SocialFeed api={api} user={user}/>;
      case 'search': return <ExploreScreen api={api}/>;
      case 'create': return <CreateReport api={api} onDone={()=>{setMineKey(k=>k+1);setPage('profile');}}/>;
      case 'profile': return <View><ProfileScreen user={user} avatar={avatar} onAvatar={setAvatar}/><MyPageButton api={api} user={user}/><MyReportsScreen key={mineKey} api={api} base={base} token={token}/></View>;
      case 'admin': return user.role==='ADMIN'?<AdminScreen api={api} base={base} token={token}/>:null;
      default: return <SettingsScreen user={user} avatar={avatar} onAvatar={setAvatar} onLogout={logout} onAdmin={()=>setPage('admin')}/>;
    }
  }

  // Desktop / wide-screen sidebar item
  function sideButton(route){const active=page===route.key;return <Pressable key={route.key} accessibilityRole="button" onPress={()=>setPage(route.key)}
    style={{flexDirection:'row',alignItems:'center',padding:14,marginVertical:3,borderRadius:16,backgroundColor:active?C.red:'transparent'}}>
    <Ionicons name={active?route.activeIcon:route.icon} size={22} color={active?C.onRed:C.muted}/>
    <Text style={{fontSize:16,marginLeft:16,color:active?C.onRed:C.muted,fontWeight:active?'800':'500'}}>{route.label}</Text>
  </Pressable>;}

  return <SafeAreaView style={s.app} edges={['top','bottom']}>
    <StatusBar barStyle={mode==='dark'?'light-content':'dark-content'} backgroundColor={C.bg}/>
    <Backdrop/>
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
    {booting?<ActivityIndicator size="large" color={C.peach} style={{marginTop:80}}/>:!user?<LoginScreen api={api} online={online} onRetry={connect} onLogin={onLogin}/>:
      <View style={{flex:1,flexDirection:'row'}}>
        {wide&&<View style={{width:245,borderRightWidth:1,borderRightColor:C.line,backgroundColor:C.card,paddingHorizontal:13,paddingTop:28}}>
          <View style={[s.row,{marginHorizontal:12,marginBottom:30}]}>
            <Logo/>
          </View>
          {routes.map(sideButton)}

        </View>}
        <View style={{flex:1}}>
          {!wide&&<View style={s.top}>
            <Logo/>
          </View>}
          {routes.filter(r=>visited.includes(r.key)).map(r=><ScreenFade key={r.key} active={page===r.key}>
            <ScrollView style={{flex:1}} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:wide||keyboardOpen?20:TAB_BAR_SPACE}}>
              {renderPage(r.key)}
            </ScrollView>
          </ScreenFade>)}
          {!wide&&!keyboardOpen&&<PillTabBar tabs={routes} activeKey={page} onChange={setPage} bottom={10}/>}
        </View>
      </View>}
    </KeyboardAvoidingView>
    {veil}
  </SafeAreaView>;
}
export default function App(){return <SafeAreaProvider><PrefsProvider><MainApp/></PrefsProvider></SafeAreaProvider>;}
