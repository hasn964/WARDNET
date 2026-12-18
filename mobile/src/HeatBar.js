import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { mix } from './styles';
import { Text } from './text';
import { fonts } from './theme';
import { NATIVE } from './motion';

// Heat bar: 10 chunky pixel cells that fill from the RIGHT toward the LEFT as danger rises.
// The colour walks yellow -> orange -> red -> blue, and the pixel flame at the left end
// takes the colour of the leftmost lit cell, so a critical report burns blue.
const HEAT_STEPS=['#F5D547','#FFC145','#FF9F43','#FF7A3D','#FF5A5F','#E5484D','#B94BFF','#6C7BFF','#3D9BFF','#1E7CFF'];
const FLAME=['...X...','..XX...','..XXX..','.XXXX.X','.XXXXXX','XXXOXXX','XXOOOXX','XXOOOXX','.XXOXX.'];
// Security-rating bands for the 1-10 heat value
export const heatRating=(n)=>n>=9?{key:'CRITICAL',color:HEAT_STEPS[9]}:n>=7?{key:'HIGH',color:HEAT_STEPS[5]}:n>=4?{key:'MEDIUM',color:HEAT_STEPS[2]}:{key:'LOW',color:HEAT_STEPS[0]};
// Pixel flame that licks like a real fire: the base stays planted while each row sways sideways
// a little more than the one below it, on two out-of-step rhythms, and the tip shimmers.
// Hotter levels burn faster and sway wider.
const SAMPLES=24;
const wave=(u,ph)=>Math.sin(2*Math.PI*u+ph)*0.62+Math.sin(4*Math.PI*u+ph*1.9+1.3)*0.38; // periodic in u
export function PixelFlame({color,core,px=2,heat=5,animate=true}) {
  const t=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    if(!animate) return undefined;
    t.setValue(0);
    const loop=Animated.loop(Animated.timing(t,{toValue:1,duration:2600-heat*130,easing:Easing.linear,useNativeDriver:NATIVE}));
    loop.start();
    return ()=>loop.stop();
  },[animate,heat,t]);
  const rows=FLAME.length;
  const sway=px*(0.55+heat*0.07); // max sideways travel at the very tip
  const input=Array.from({length:SAMPLES+1},(_,i)=>i/SAMPLES);
  return <View style={{width:7*px,height:rows*px}}>
    {FLAME.map((row,y)=>{
      const lift=(rows-1-y)/(rows-1);            // 0 at the base, 1 at the tip
      const amp=sway*lift*lift;                   // grows toward the top
      const ph=y*0.55;                            // each row lags the one below -> a travelling wave
      const x=t.interpolate({inputRange:input,outputRange:input.map(u=>amp*wave(u,ph))});
      const shimmer=t.interpolate({inputRange:input,outputRange:input.map(u=>1-0.35*lift*(0.5+0.5*Math.sin(2*Math.PI*3*u+y)))});
      return <Animated.View key={y} style={{position:'absolute',left:0,top:y*px,width:7*px,height:px,opacity:shimmer,transform:[{translateX:x}]}}>
        {row.split('').map((ch,xx)=>ch==='.'?null:
          <View key={xx} style={{position:'absolute',left:xx*px,top:0,width:px,height:px,backgroundColor:ch==='O'?core:color}}/>)}
      </Animated.View>;
    })}
  </View>;
}
const lighten=(hex,t)=>mix(hex,'#FFFFFF',t);
const darken=(hex,t)=>mix(hex,'#000000',t);
const P=3; // one "pixel" of the bar, in dp
// Pixel rhombus (7x7 diamond) = one danger level
const DIAMOND=[0,1,2,3,2,1,0].map(d=>3-d); // half-width per row
function Diamond({px,color,on}) {
  const edge=on?darken(color,0.5):'#454B58', fill=on?color:'#171A21', hi=on?lighten(color,0.5):'#171A21', sh=on?darken(color,0.25):'#171A21';
  return <View style={{width:7*px,height:7*px}}>
    {DIAMOND.map((half,y)=>{
      const cells=[];
      for(let x=3-half;x<=3+half;x++){
        const isEdge=x===3-half||x===3+half||half===0;
        const c=isEdge?edge:(y<3&&x<=3-half+1)?hi:(y>3&&x>=3+half-1)?sh:fill;
        cells.push(<View key={x} style={{position:'absolute',left:x*px,top:y*px,width:px,height:px,backgroundColor:c}}/>);
      }
      return cells;
    })}
  </View>;
}
// Plain bar joining two levels; lit only when both neighbours are lit
function Link({len,px,color,on}) {
  return <View style={{width:len,height:2*px,backgroundColor:on?color:'#171A21'}}>
    <View style={{position:'absolute',left:0,right:0,top:0,height:px/2,backgroundColor:on?lighten(color,0.45):'#0E1015'}}/>
    <View style={{position:'absolute',left:0,right:0,bottom:0,height:px/2,backgroundColor:on?darken(color,0.45):'#0E1015'}}/>
  </View>;
}
// flameOnly: just the flame, tinted by the danger level (used on search tiles)
export default function HeatBar({heat,onChange,flameOnly=false}) {
  const n=Math.max(0,Math.min(10,Math.round(heat||0)));
  if(!n&&!onChange) return null;
  const lead=n?HEAT_STEPS[n-1]:'#555B66';
  const rating=heatRating(n);
  const core=n>=7?'#D6ECFF':'#FFF3B0';
  if(flameOnly) return <View accessibilityLabel={`Danger ${n} of 10`}><PixelFlame color={lead} core={core} px={2} heat={n}/></View>;
  const dp=onChange?3:2;               // pixel size of a diamond
  const link=onChange?5:4;             // connector length
  const node=(i)=><Diamond px={dp} color={HEAT_STEPS[i]} on={i<n}/>;
  return <View accessibilityLabel={`Danger ${n} of 10`} style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap'}}>
    <View style={{marginRight:8}}><PixelFlame color={lead} core={core} px={3} heat={n}/></View>
    <View style={{marginRight:8}}>
      <View style={{flexDirection:'row-reverse',alignItems:'center'}}>
        {HEAT_STEPS.map((col,i)=><React.Fragment key={i}>
          {onChange?<Pressable hitSlop={6} onPress={()=>onChange(i+1)}>{node(i)}</Pressable>:node(i)}
          {i<9&&<Link len={link} px={dp} color={HEAT_STEPS[i+1]} on={i+1<n}/>}
        </React.Fragment>)}
      </View>
    </View>
    <Text style={{color:rating.color,fontFamily:fonts.pixel,fontSize:8,letterSpacing:0.5,marginVertical:2}}>{rating.key}</Text>
  </View>;
}
