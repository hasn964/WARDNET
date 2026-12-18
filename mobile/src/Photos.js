import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, View } from 'react-native';
import { C, s } from './styles';
import { Text } from './text';
import { usePrefs } from './prefs';
import { fetchPrivateImage, normalizeBaseUrl } from './api';

export function PrivatePhoto({base,token,url,size}) {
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
  return <View style={{width:size,height:size,backgroundColor:C.line}}>{src
    ? <Image source={typeof src==='string'?{uri:src}:src} resizeMode="cover" style={{width:size,height:size}} />
    : <View style={{flex:1,justifyContent:'center',alignItems:'center'}}>{error?<Text style={s.muted}>{t('mine.imgError')}</Text>:<ActivityIndicator color={C.accent}/>}</View>}
  </View>;
}
// Instagram-style media: square, swipe sideways between photos, dots underneath
export function PhotoCarousel({photos,base,token}) {
  const [w,setW]=useState(0); const [idx,setIdx]=useState(0);
  return <View onLayout={e=>setW(e.nativeEvent.layout.width)} style={{width:'100%'}}>
    {w>0&&<ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={16}
      onScroll={e=>setIdx(Math.round(e.nativeEvent.contentOffset.x/w))} style={{width:w,height:w}}>
      {photos.map(p=><PrivatePhoto key={p.id} base={base} token={token} url={p.url} size={w}/>)}
    </ScrollView>}
    {photos.length>1&&<>
      <View style={{position:'absolute',top:10,right:10,backgroundColor:'rgba(0,0,0,0.6)',borderRadius:10,paddingHorizontal:8,paddingVertical:2}}>
        <Text style={{color:'#fff',fontSize:11,fontWeight:'700'}}>{idx+1}/{photos.length}</Text></View>
      <View style={{flexDirection:'row',justifyContent:'center',paddingTop:8}}>
        {photos.map((p,i)=><View key={p.id} style={{width:6,height:6,borderRadius:3,marginHorizontal:3,backgroundColor:i===idx?C.accent:C.line}}/>)}
      </View></>}
  </View>;
}
