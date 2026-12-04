import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react-native';
import { T, row } from './ui';
import { useByoo } from '@/lib/state';

export function AccountRow({title, summary, icon:Icon, children}:{title:string;summary:string;icon:LucideIcon;children:ReactNode}) {
  const [open,setOpen]=useState(false);
  const {colors}=useByoo();
  const Chevron=open?ChevronUp:ChevronDown;
  return <View style={{borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.border}}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} accessibilityLabel={title+', '+summary} onPress={()=>setOpen(!open)}
      style={({pressed})=>[row,{paddingVertical:14,opacity:pressed?.7:1}]}>
      <Icon size={21} strokeWidth={1.6} color={colors.text}/>
      <View style={{flex:1,gap:2}}><T kind="label">{title}</T><T kind="small" color={colors.muted}>{summary}</T></View><Chevron size={16} color={colors.muted}/>
    </Pressable>
    {open&&<View style={{gap:13,paddingBottom:18}}>{children}</View>}
  </View>;
}
