import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { partnerMarkPaths } from '@byoo/design';
import { useByoo } from '@/lib/state';

export function Dots({ count = 28, projected = 0, compact = false }: { count?: number; projected?: number; compact?: boolean }) {
  const { colors } = useByoo();
  return <View accessible accessibilityLabel={count + ' of 40 progress dots. Your proposed pledge adds '+projected+' dots.'} style={{gap: compact?4:7}}>{[0,1,2,3].map(r => <View key={r} style={{flexDirection:'row',gap:compact?4:7}}>{Array.from({length:10},(_,c)=><View key={c} style={{flex:1,aspectRatio:1,maxWidth:compact?8:19,borderRadius:30,backgroundColor:r*10+c<count?colors.primary:r*10+c<count+projected?colors.coral:colors.elevated}}/>)}</View>)}</View>;
}
type Scene = 'basket' | 'retail' | 'protection' | 'hub' | 'together';
export function SceneArt({ scene = 'basket', small = false }: { scene?: Scene; small?: boolean }) {
  const { colors } = useByoo();
  const paper = colors.surface, base = colors.lavender, ink = colors.text;
  const emphasis = colors.coral, detail = colors.elevated;
  return <View importantForAccessibility="no-hide-descendants" style={{ backgroundColor:base,borderRadius:small?16:26,overflow:'hidden' }}><Svg width="100%" height={small?115:195} viewBox="0 0 320 190" preserveAspectRatio="xMidYMid meet">
    <Circle cx="174" cy="100" r="105" stroke={colors.border} strokeWidth="1" fill="none"/><Circle cx="174" cy="100" r="76" stroke={colors.border} strokeWidth="1" fill="none"/>
    <Path d="M12 44h18m-9-9v18 M286 143h16m-8-8v16" fill="none" stroke={paper} strokeWidth="2"/>
    {scene === 'basket' || scene === 'retail' ? <G>
      <G transform="translate(154 35) rotate(12)"><Rect x="0" y="0" width="58" height="88" rx="4" fill={detail}/><Rect x="6" y="7" width="46" height="5" rx="2" fill={ink}/><Circle cx="28" cy="41" r="16" fill={ink}/><Path d="m20 41 6 5 11-13" fill="none" stroke={detail} strokeWidth="4"/></G>
      <G transform="translate(104 30) rotate(-11)"><Rect width="52" height="92" rx="5" fill={emphasis}/><Path d="M8 16h36M8 74h36" stroke={ink} strokeWidth="3"/><Path d="m26 25 11 15-11 15-11-15z" fill={paper}/></G>
      <Path d="M70 92h163l-14 59a12 12 0 0 1-12 9H99a12 12 0 0 1-11-9z" fill={paper} stroke={ink} strokeWidth="4"/><Path d="M94 93l42-46m70 46-39-45" stroke={ink} strokeWidth="6" strokeLinecap="round"/>
      {[107,129,151,173,195].map(x=><Line key={x} x1={x} y1="108" x2={x+3} y2="143" stroke={base} strokeWidth="6" strokeLinecap="round"/>)}
      <Path d="M72 93h161" stroke={ink} strokeWidth="10" strokeLinecap="round"/>
      {scene === 'retail' && <G transform="translate(200 31) rotate(12)"><Rect width="59" height="33" rx="8" fill={detail}/><SvgText x="10" y="22" fontWeight="bold" fontSize="16" fill={ink}>Rs ↑</SvgText></G>}
    </G> : scene === 'protection' ? <G><Ellipse cx="160" cy="132" rx="65" ry="21" fill={colors.border}/><Circle cx="160" cy="92" r="66" stroke={colors.primary} strokeWidth="4" fill="none" strokeDasharray="310 35"/><Path d="M160 43l40 16v29c0 30-23 48-40 57-18-9-40-28-40-57V59z" fill={paper} stroke={ink} strokeWidth="4"/><Path d="m143 93 13 12 25-31" fill="none" stroke={ink} strokeWidth="8" strokeLinecap="round"/></G>
      : scene==='hub' ? <G><Path d="M86 79l72-46 78 46-11 13H97z" fill={emphasis} stroke={ink} strokeWidth="4"/><Rect x="100" y="85" width="120" height="65" fill={paper} stroke={ink} strokeWidth="4"/><Rect x="115" y="104" width="32" height="46" fill={base}/><Rect x="162" y="105" width="40" height="27" fill={detail} stroke={ink} strokeWidth="3"/><Path d="M79 151h162" stroke={ink} strokeWidth="5"/><G transform="translate(200 86) rotate(9)"><Rect width="75" height="34" rx="8" fill={detail}/><SvgText x="8" y="23" fontSize="18" fill={ink}>• • • •</SvgText></G></G>
      : <G>{Array.from({length:40},(_,i)=><Circle key={i} cx={79+i%10*18} cy={58+Math.floor(i/10)*22} r="6" fill={i<29?ink:colors.border} opacity={i<29?1:.4}/>)}</G>}
    <G transform="translate(30 146) scale(.88)">{partnerMarkPaths.map(d=><Path d={d} fill={ink} key={d}/>)}</G>
  </Svg></View>;
}
