import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon } from 'react-native-svg';
import { ArrowRight, House, MapPin, Store, UsersRound } from 'lucide-react-native';
import { useByoo } from '@/lib/state';
import { T, between, row } from '../ui';

const houses = [
  [67,71,27,21],[124,54,29,15],[188,35,26,18],[230,53,16,13],
  [32,121,23,17],[101,96,29,24],[165,79,24,17],[231,91,36,24],[296,71,22,17],
  [69,153,29,20],[137,136,20,18],[201,120,26,21],[272,127,32,20],[325,104,16,12],
  [111,181,24,17],[181,164,31,22],[247,163,23,17],[294,150,20,15],
];
const stops = [
  {name:'Households', text:'Start with one household.', icon:House, route:'M101 101l27 16 24-14'},
  {name:'Pool', text:'Neighbours pledge together.', icon:UsersRound, route:'M101 101l27 16 24-14 22 13 27-16 19 11'},
  {name:'Hub', text:'Collect from one local hub.', icon:Store, route:'M101 101l27 16 24-14 22 13 27-16 19 11 37-21'},
];

function HouseBlock({ data, active, hub }: { data:number[]; active:boolean; hub:boolean }) {
  const [x,y,w,h]=data;
  const depth=w*.5;
  const stroke = active?'#3E4095':'#797B6F';
  return <G transform={`translate(${x} ${y})`} stroke={stroke} strokeWidth={.85} strokeLinejoin="round">
    <Ellipse cx={4} cy={depth*.52} rx={w*1.18} ry={depth*.69} fill="#A9AB973C" stroke="none"/>
    <Polygon points={`0,${depth} ${w},0 ${w},${-h} 0,${depth-h}`} fill={active?'#9899CF':'#DAD9C7'}/>
    <Polygon points={`0,${depth} ${-w},0 ${-w},${-h} 0,${depth-h}`} fill={active?'#BCBCE3':'#EFEDDB'}/>
    <Polygon points={`${-w},${-h} 0,${-depth-h} ${w},${-h} 0,${depth-h}`} fill={active?'#ECEBFA':'#FCF9E9'}/>
    <Path d={`M${-w+4} ${-h}l${w-4} ${-depth+2} ${w-4} ${depth-2} -${w-4} ${depth-2}z`} fill="none" strokeWidth={.65}/>
    {[.25,.55,.8].map(t=><G key={t} fill={active?'#575992':'#A6A996'} stroke="none">
      <Path d={`M${-w*t} ${depth*(1-t)-h*.75}l-3 -1.5v${h*.25}l3 1.5z`}/>
      <Path d={`M${w*t} ${depth*(1-t)-h*.75}l3 -1.5v${h*.25}l-3 1.5z`}/>
    </G>)}
    {hub && <Path d={`M${w*.15} ${depth*.85-h*.4}l${w*.7} ${-depth*.7} -3 -3 -${w*.7} ${depth*.7}z`} fill="#474890"/>}
  </G>;
}

export function Quarter({ initial = 0, interactive = true }: { initial?:number; interactive?:boolean }) {
  const [stop,setStop]=useState(initial);
  const { colors }=useByoo();
  return <View style={[s.plate,{backgroundColor:'#E9E8D8'}]}>
    <View style={[between,{paddingHorizontal:14,paddingTop:11}]}><View style={[row,{gap:4}]}><MapPin size={13} color="#42453D"/><T kind="mono" color="#42453D" style={s.meta}>ISLAMABAD</T></View>
      <T kind="mono" color="#595D4C" style={s.meta}>ILLUSTRATED SECTOR</T></View>
    <View accessible accessibilityLabel={stops[stop].text} style={{width:'100%',aspectRatio:1.96}}>
      <Svg width="100%" height="100%" viewBox="0 8 360 187">
        <G stroke="#D0D1BE" strokeWidth={.75}>{Array.from({length:16},(_,i)=><G key={i}>
          <Line x1={i*34-190} y1={-20} x2={i*34+260} y2={205}/><Line x1={i*34-190} y1={205} x2={i*34+260} y2={-20}/>
        </G>)}</G>
        <G fill="none" stroke="#F7F5E9" strokeWidth={6} strokeLinejoin="round"><Path d="M-20 91l235 118M-10 36l345 174M40 6l340 170M5 175L327 15M52 197L368 40M-35 136L236 1"/></G>
        <Path d={stops[stop].route} stroke="#565392" strokeWidth={2} fill="none" strokeDasharray="3 2"/>
        {houses.map((data,i)=><HouseBlock key={i} data={data} hub={i===7} active={i===5 || (stop>0&&[6,10,11].includes(i)) || (stop===2&&i===7)}/>)}
        <G fill="#777B60" stroke="#606450" strokeWidth={.75}>{[[45,94],[174,54],[254,70],[96,126],[210,155],[303,125],[157,160]].map(([x,y])=><G key={x}><Path d={`M${x} ${y}v8`} fill="none"/><Ellipse cx={x} cy={y-3} rx="3.8" ry="7"/></G>)}</G>
        {stop===2 && <G><Circle cx={231} cy={56} r={7} fill="#494880"/><Circle cx={231} cy={56} r={2.5} fill="#FAF9F3"/></G>}
      </Svg></View>
    {interactive && <View style={[s.stops,{backgroundColor:colors.surface,borderColor:colors.border}]}>{stops.map((item,i)=><Pressable key={item.name} accessibilityRole="button" accessibilityState={{selected:stop===i}} accessibilityLabel={item.text} onPress={()=>setStop(i)} style={[s.stop,{backgroundColor:stop===i?colors.elevated:'transparent'}]}>
      <item.icon size={14} color={stop===i?colors.primaryDeep:colors.muted}/><T kind="small" color={stop===i?colors.text:colors.muted} style={{fontSize:12}}>{item.name}</T>{i<2&&<ArrowRight size={9} color={colors.muted}/>}
    </Pressable>)}</View>}
  </View>;
}

const s=StyleSheet.create({plate:{overflow:'hidden',borderRadius:8},meta:{fontSize:9,letterSpacing:1},stops:{flexDirection:'row',borderTopWidth:StyleSheet.hairlineWidth,padding:4},stop:{flex:1,flexDirection:'row',gap:5,alignItems:'center',justifyContent:'center',minHeight:44,borderRadius:5}});
