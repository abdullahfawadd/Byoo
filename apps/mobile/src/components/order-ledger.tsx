import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { BottomSheet, RNHostView } from '@expo/ui';
import { Check, X } from 'lucide-react-native';
import type { Tracker } from '@byoo/contracts';
import { useByoo } from '@/lib/state';
import { poolLabel } from '@/lib/order-status';
import { T, between } from './ui';

export function ReviewSheet({visible,close,title,children,busy=false}:{visible:boolean;close:()=>void;title:string;children:ReactNode;busy?:boolean}) {
  const {colors}=useByoo();
  const {height}=useWindowDimensions();
  return <BottomSheet isPresented={visible} onDismiss={busy?()=>{}:close} containerColor={colors.surface} shouldDismissOnBackPress={!busy} shouldDismissOnClickOutside={!busy} contentPadding={{left:0,right:0,bottom:8}}>
    <RNHostView matchContents={{vertical:true}}><ScrollView style={{maxHeight:height*.75,backgroundColor:colors.surface}} contentContainerStyle={{paddingHorizontal:22,paddingBottom:26,gap:16}}>
      <View style={between}><T kind="title" accessibilityRole="header" style={{flex:1}}>{title}</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Close review" disabled={busy} onPress={close} style={[styles.close,{backgroundColor:colors.elevated}]}><X size={19} color={colors.text}/></Pressable></View>
      {children}
    </ScrollView></RNHostView>
  </BottomSheet>;
}

export function Timeline({events}:{events:Tracker['events']}) {
  const {colors}=useByoo();
  return <View>{events.map((event,i)=><View key={event.id} style={styles.line}>
    <View style={{width:26,alignItems:'center'}}><View style={[styles.marker,{backgroundColor:colors.lavender}]}><Check size={12} color={colors.primaryDeep}/></View>
      {i<events.length-1&&<View style={{flex:1,width:1,backgroundColor:colors.border}}/>}</View>
    <View style={{gap:4,flex:1,paddingBottom:15}}><T kind="label">{poolLabel(event.type)}</T><T kind="small" color={colors.muted}>{new Date(event.timestamp).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</T></View>
  </View>)}</View>;
}
const styles=StyleSheet.create({close:{width:44,height:44,borderRadius:22,justifyContent:'center',alignItems:'center'},line:{flexDirection:'row',gap:10},marker:{width:22,height:22,borderRadius:11,alignItems:'center',justifyContent:'center'}});
