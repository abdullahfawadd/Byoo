import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BottomSheet, RNHostView } from '@expo/ui';
import Svg, { Circle, Line } from 'react-native-svg';
import { ArrowUpRight, X } from 'lucide-react-native';
import { type Pool } from '@byoo/contracts';
import { useByoo } from '@/lib/state';
import { remaining } from '@/lib/format';
import { poolLabel } from '@/lib/order-status';
import { T, Pair, row, between } from './ui';

function Dial({ quantity, target, proposed, size }: {quantity:number;target:number;proposed:number;size:number}) {
  const {colors}=useByoo();
  const ratio=Math.min(1,Math.max(0,quantity/Math.max(1,target)));
  const added=Math.min(1,Math.max(ratio,(quantity+proposed)/Math.max(1,target)));
  const percent=Math.floor(ratio*100);
  return <View accessible accessibilityLabel={quantity+' of '+target+' units pledged, '+percent+' percent'} style={{height:size,width:size,alignItems:'center',justifyContent:'center'}}>
    <Svg width={size} height={size} style={StyleSheet.absoluteFill} viewBox="0 0 200 200">
      <Circle cx="100" cy="100" r="68" fill="none" stroke={colors.border} strokeWidth="0.8"/>
      {Array.from({length:40},(_,i)=>{
        const a=-Math.PI/2+i*Math.PI/20, inner=i%5===0?75:80;
        return <Line key={i} x1={100+inner*Math.cos(a)} y1={100+inner*Math.sin(a)} x2={100+92*Math.cos(a)} y2={100+92*Math.sin(a)} stroke={i<Math.round(40*ratio)?colors.primary:i<Math.round(40*added)?colors.coral:colors.border} strokeWidth={i%5===0?4:3.2} strokeLinecap="round"/>;
      })}
    </Svg>
    <T kind={size>150?'hero':'subhead'} style={{fontVariant:['tabular-nums']}}>{percent}%</T>
    {size>150&&<T kind="small" color={colors.muted}>pledged</T>}
  </View>;
}

export function PoolLedger({pool,proposed=0}:{pool:Pool;proposed?:number}) {
  const [expanded,setExpanded]=useState(false);
  const {colors}=useByoo();
  const left=Math.max(0,pool.targetMoq-pool.currentQuantity);
  return <>
    <Pressable accessibilityRole="button" accessibilityState={{expanded}} accessibilityLabel={'View pool progress. '+pool.currentQuantity+' of '+pool.targetMoq+' units pledged'} onPress={()=>setExpanded(true)}
      style={({pressed})=>[styles.summary,{borderColor:colors.border,opacity:pressed ? .76 : 1}]}>
      <Dial size={91} quantity={pool.currentQuantity} target={pool.targetMoq} proposed={proposed}/>
      <View style={{flex:1,gap:3}}><T kind="mono" color={colors.muted}>POOL PROGRESS</T><T kind="subhead">{left?left+' units to go':'Target reached'}</T>
        <T kind="small" color={colors.muted}>{pool.participants} participants · {pool.currentQuantity}/{pool.targetMoq} units</T></View>
      <ArrowUpRight size={18} color={colors.text}/>
    </Pressable>
    {pool.forecast && <View style={{backgroundColor:colors.lavender,borderRadius:20,padding:16,gap:7}}>
      <View style={between}>
        <T kind="mono" color={colors.primaryDeep}>{pool.forecast.fallback ? 'RULE ESTIMATE' : 'AI POOL FORECAST'}</T>
        <T kind="subhead">{Math.round(pool.forecast.probability*100)}%</T>
      </View>
      <T kind="label">Chance of reaching {pool.targetMoq} units by the deadline</T>
      <T kind="small" color={colors.muted}>{pool.forecast.fallback ? 'Using pledge progress, pace and time left while AI is unavailable.' :
        (pool.forecast.early ? 'Early estimate. ' : '')+'Based on 14,000 simulated pools. Actual demand may vary.'}</T>
      {!pool.forecast.fallback && pool.forecast.reasons.slice(0,2).map(reason=><T key={reason} kind="small">{reason}</T>)}
    </View>}
    <BottomSheet isPresented={expanded} onDismiss={()=>setExpanded(false)} containerColor={colors.surface} contentPadding={{left:0,right:0,bottom:12}}>
      <RNHostView matchContents={{vertical:true}}>
        <View style={{paddingHorizontal:22,paddingBottom:16,gap:12,backgroundColor:colors.surface}}>
          <View style={between}><View style={{flex:1}}><T kind="small" color={colors.muted}>{pool.sector} · {poolLabel(pool.status)}</T><T kind="title" accessibilityRole="header">Pool progress</T></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close pool progress" onPress={()=>setExpanded(false)} style={[styles.close,{backgroundColor:colors.elevated}]}><X size={19} color={colors.text}/></Pressable></View>
          <View style={{alignItems:'center'}}><Dial size={168} quantity={pool.currentQuantity} target={pool.targetMoq} proposed={proposed}/></View>
          <Pair label="Pledged so far" value={pool.currentQuantity+' units'}/><Pair label="Wholesale target" value={pool.targetMoq+' units'}/>
          {proposed>0&&<View style={row}><View style={{width:10,height:10,borderRadius:5,backgroundColor:colors.coral}}/><T kind="small">Your proposed pledge adds {proposed} {proposed===1?'unit':'units'}.</T></View>}
          <Pair label="Participants" value={String(pool.participants)}/><Pair label="Discovery radius" value={pool.radiusKm+' km'}/>
          <Pair label="Time remaining" value={remaining(pool.expiresAt)}/>{pool.forecast && <Pair label="Estimate source" value={pool.forecast.modelVersion}/>}
        </View>
      </RNHostView>
    </BottomSheet>
  </>;
}
const styles=StyleSheet.create({summary:{...row,gap:13,borderTopWidth:1,borderBottomWidth:1,paddingVertical:13},close:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center'}});
