import React from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight, Minus, Plus, RotateCcw } from 'lucide-react-native';

import { router } from 'expo-router';
import { useByoo } from '@/lib/state';

export const face = { display: 'SoraBold', body: 'Inter', bold: 'InterBold', mono: 'DMMono' };
type TextKind = 'hero' | 'title' | 'subhead' | 'body' | 'small' | 'label' | 'mono' | 'value';
const type: Record<TextKind, TextStyle> = {
  hero: { fontFamily: face.display, fontSize: 37, lineHeight: 45, letterSpacing: -1.8 },
  title: { fontFamily: face.display, fontSize: 29, lineHeight: 37, letterSpacing: -1.3 },
  subhead: { fontFamily: face.display, fontSize: 19, lineHeight: 26, letterSpacing: -.65 },
  body: { fontFamily: face.body, fontSize: 15, lineHeight: 23 },
  small: { fontFamily: face.body, fontSize: 13, lineHeight: 20 },
  label: { fontFamily: face.bold, fontSize: 14, lineHeight: 20 },
  mono: { fontFamily: face.mono, fontSize: 12, lineHeight: 17, letterSpacing: .35 },
  value: { fontFamily: face.mono, fontSize: 23, lineHeight: 30, letterSpacing: -.8 },
};
export function T({ kind = 'body', color, style, children, ...props }: React.ComponentProps<typeof Text> & { kind?: TextKind; color?: string }) {
  const { colors } = useByoo();
  return <Text {...props} style={[type[kind], { color: color || colors.text }, style]}>{children}</Text>;
}
export function Mark({ color, size = 37 }: { color?: string; size?: number }) {
  const { darkMode } = useByoo();
  return <Image accessible={false} resizeMode="contain" source={darkMode ? require('../../assets/byoo-mark-dark.png') : require('../../assets/byoo-mark.png')} style={{width:size,height:size,tintColor:color}}/>;
}
export function Brand({ color }: { color?: string }) {
  const { darkMode } = useByoo();
  return <Image accessible accessibilityLabel="Byoo" source={darkMode ? require('../../assets/byoo-wordmark-dark.png') : require('../../assets/byoo-wordmark.png')} resizeMode="contain" style={{width:106,height:37,tintColor:color}}/>;
}
export const row: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 10 };
export const between: ViewStyle = { ...row, justifyContent: 'space-between' };
export function Page({ children, refresh, refreshing = false, bottom = 24, style }: React.PropsWithChildren<{refresh?: () => void; refreshing?: boolean; bottom?: number; style?: StyleProp<ViewStyle>}>) {
  const { colors } = useByoo(); const insets = useSafeAreaInsets();
  return <KeyboardAvoidingView behavior="height" style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" refreshControl={refresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]}/> : undefined} contentContainerStyle={[{ paddingHorizontal: 20, paddingTop: insets.top + 14, paddingBottom: bottom + insets.bottom, width: '100%', maxWidth: 740, alignSelf: 'center', gap: 18 }, style]}>
      {children}
    </ScrollView>
  </KeyboardAvoidingView>;
}
export function Back({ label = 'Back', onPress }: { label?: string; onPress?: () => void }) {
  const { colors } = useByoo();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress || (() => router.canGoBack() ? router.back() : router.replace('/discover'))} style={[row, { minHeight: 44, alignSelf: 'flex-start' }]}><ArrowLeft size={19} color={colors.text}/><T kind="label">{label}</T></Pressable>;
}
export function Card({ children, style }: React.PropsWithChildren<{style?: StyleProp<ViewStyle>}>) {
  const { colors } = useByoo();
  return <View style={[{ paddingTop: 16, paddingBottom: 6, gap: 11, borderColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }, style]}>{children}</View>;
}
export function Button({ label, onPress, secondary, busy, disabled, arrow = false, testID }: { label: string; onPress: () => void; secondary?: boolean; busy?: boolean; disabled?: boolean; arrow?: boolean; testID?: string }) {
  const { colors } = useByoo(); const tint = secondary ? colors.text : colors.background;
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress} style={({pressed}) => [row, { minHeight: 52, justifyContent: 'center', borderRadius: 30, paddingHorizontal: 18, paddingVertical: 11, backgroundColor: secondary ? colors.surface : colors.text, borderWidth: secondary ? 1 : 0, borderColor: colors.border, opacity: disabled || busy ? .55 : pressed ? .82 : 1 }]}>
    {busy ? <ActivityIndicator color={tint}/> : <><T kind="label" color={tint}>{label}</T>{arrow && <ArrowRight size={18} color={tint}/>}</>}
  </Pressable>;
}
export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const { colors } = useByoo();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean(active) }} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, paddingVertical: 10, justifyContent: 'center', backgroundColor: active ? colors.text : colors.surface, borderRadius: 28, borderColor: active ? colors.text : colors.border, borderWidth: 1, opacity: pressed ? .7 : 1 })}><T kind="label" color={active ? colors.background : colors.text}>{label}</T></Pressable>;
}
export function Field({ label, ...props }: TextInputProps & { label: string; ref?:React.Ref<React.ComponentRef<typeof TextInput>> }) {
  const { colors } = useByoo();
  return <View style={{gap: 6}}><T kind="label">{label}</T><TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} selectionColor={colors.primary} {...props} style={[{ fontFamily: face.body, fontSize: 16, color: colors.text, minHeight: props.multiline ? 100 : 52, textAlignVertical: props.multiline ? 'top' : 'center', borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 12 }, props.style]}/></View>;
}
export function Badge({ children, accent = 'lavender' }: React.PropsWithChildren<{ accent?: 'lavender' | 'citrus' | 'coral' }>) {
  const {colors}=useByoo();
  return <View style={{ alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: colors[accent] }}><T kind="mono" color={accent === 'lavender' ? colors.primaryDeep : colors.accentInk}>{children}</T></View>;
}
export function ErrorLine({ message }: { message?: string }) {
  const { colors } = useByoo();
  return message ? <T accessibilityLiveRegion="polite" color={colors.error} kind="small">{message}</T> : null;
}
export function Status({ loading, error, empty, refresh }: { loading?: boolean; error?: string; empty?: string; refresh?: () => void }) {
  const { colors } = useByoo();
  if (error) return <Card><ErrorLine message={error}/>{refresh && <Pressable accessibilityRole="button" onPress={refresh} style={[row,{minHeight:44}]}><RotateCcw size={17} color={colors.primary}/><T kind="label" color={colors.primary}>Try again</T></Pressable>}</Card>;
  if (loading) return <View accessibilityLabel="Loading" style={{ padding: 20 }}><ActivityIndicator color={colors.primary}/></View>;
  return empty ? <Card><T color={colors.muted}>{empty}</T></Card> : null;
}
export function Counter({ value, onChange, max = 40, min = 1, label = 'Quantity' }: { value: number; onChange: (value: number) => void; min?: number; max?: number; label?: string }) {
  const {colors}=useByoo();
  return <View style={between}><T kind="label">{label}</T><View style={[row,{gap: 8}]}>
    {[-1,0,1].map(n => n === 0 ? <T key={n} kind="value" style={{ minWidth: 28, textAlign:'center' }}>{value}</T> : <Pressable key={n} accessibilityRole="button" accessibilityLabel={n < 0 ? 'Decrease '+label : 'Increase '+label} disabled={n<0 ? value<=min : value>=max} onPress={()=>onChange(Math.max(min, Math.min(max,value+n)))} style={{ width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:15,backgroundColor:colors.elevated,opacity:(n<0 ? value<=min : value>=max) ? .42:1 }}>{n<0 ? <Minus size={19} color={colors.text}/> : <Plus size={19} color={colors.text}/>}</Pressable>)}</View></View>;
}
export function Pair({ label, value, primary }: { label: string; value: string; primary?: boolean }) {
  const {colors}=useByoo(); return <View style={[between,{alignItems:'baseline'}]}><T kind={primary ? 'label':'small'} color={primary ? colors.text:colors.muted} style={{flex:1}}>{label}</T><T kind={primary?'subhead':'mono'}>{value}</T></View>;
}
