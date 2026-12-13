import React from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight, Minus, Plus, RotateCcw } from 'lucide-react-native';

import { router } from 'expo-router';
import { useByoo } from '@/lib/state';
import { ScalePress } from './motion';

export const face = { display: 'SoraBold', body: 'Inter', bold: 'InterBold', mono: 'InterBold' };
type TextKind = 'hero' | 'title' | 'subhead' | 'body' | 'small' | 'label' | 'mono' | 'value';
const type: Record<TextKind, TextStyle> = {
  hero: { fontFamily: face.display, fontSize: 36, lineHeight: 43, letterSpacing: -1.6 },
  title: { fontFamily: face.display, fontSize: 27, lineHeight: 34, letterSpacing: -1.1 },
  subhead: { fontFamily: face.display, fontSize: 18, lineHeight: 24, letterSpacing: -0.5 },
  body: { fontFamily: face.body, fontSize: 15, lineHeight: 23 },
  small: { fontFamily: face.body, fontSize: 13, lineHeight: 19 },
  label: { fontFamily: face.bold, fontSize: 14, lineHeight: 20 },
  mono: { fontFamily: face.mono, fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  value: { fontFamily: face.mono, fontSize: 22, lineHeight: 29, letterSpacing: -0.7 },
};

export function T({ kind = 'body', color, style, children, ...props }: React.ComponentProps<typeof Text> & { kind?: TextKind; color?: string }) {
  const { colors } = useByoo();
  return <Text {...props} style={[type[kind], { color: color || colors.text }, style]}>{children}</Text>;
}

export function Mark({ color, size = 37 }: { color?: string; size?: number }) {
  const { darkMode } = useByoo();
  return <Image accessible={false} resizeMode="contain" source={darkMode ? require('../../assets/byoo-mark-dark.png') : require('../../assets/byoo-mark.png')} style={{ width: size, height: size, tintColor: color }} />;
}

export function Brand({ color }: { color?: string }) {
  const { darkMode } = useByoo();
  return <Image accessible accessibilityLabel="Byoo" source={darkMode ? require('../../assets/byoo-wordmark-dark.png') : require('../../assets/byoo-wordmark.png')} resizeMode="contain" style={{ width: 102, height: 35, tintColor: color }} />;
}

export const row: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 10 };
export const between: ViewStyle = { ...row, justifyContent: 'space-between' };

export function Page({ children, refresh, refreshing = false, bottom = 28, style }: React.PropsWithChildren<{ refresh?: () => void; refreshing?: boolean; bottom?: number; style?: StyleProp<ViewStyle> }>) {
  const { colors } = useByoo();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="height" style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={refresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} /> : undefined}
        contentContainerStyle={[{ paddingHorizontal: 20, paddingTop: insets.top + 14, paddingBottom: bottom + insets.bottom, width: '100%', maxWidth: 740, alignSelf: 'center', gap: 18 }, style]}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Back({ label = 'Back', onPress }: { label?: string; onPress?: () => void }) {
  const { colors } = useByoo();
  return (
    <ScalePress
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress || (() => (router.canGoBack() ? router.back() : router.replace('/discover')))}
      style={[row, { minHeight: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignSelf: 'flex-start' }]}
    >
      <ArrowLeft size={17} color={colors.text} />
      <T kind="label">{label}</T>
    </ScalePress>
  );
}

export function Card({ children, style }: React.PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const { colors } = useByoo();
  return (
    <View
      style={[
        {
          padding: 18,
          gap: 12,
          borderRadius: 16,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Button({ label, onPress, secondary, busy, disabled, arrow = false, testID }: { label: string; onPress: () => void; secondary?: boolean; busy?: boolean; disabled?: boolean; arrow?: boolean; testID?: string }) {
  const { colors } = useByoo();
  const tint = secondary ? colors.text : colors.onPrimary;
  return (
    <ScalePress
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={[
        row,
        {
          minHeight: 54,
          justifyContent: 'center',
          borderRadius: 999,
          paddingHorizontal: 22,
          paddingVertical: 12,
          backgroundColor: secondary ? colors.surface : colors.primary,
          borderWidth: secondary ? 1 : 0,
          borderColor: colors.border,
          opacity: disabled || busy ? 0.55 : 1,
        },
      ]}
    >
      {busy ? <ActivityIndicator color={tint} /> : <><T kind="label" color={tint}>{label}</T>{arrow && <ArrowRight size={18} color={tint} />}</>}
    </ScalePress>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const { colors } = useByoo();
  return (
    <ScalePress
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(active) }}
      onPress={onPress}
      style={{
        minHeight: 42,
        paddingHorizontal: 16,
        paddingVertical: 9,
        justifyContent: 'center',
        backgroundColor: active ? colors.primary : colors.surface,
        borderRadius: 999,
        borderColor: active ? colors.primary : colors.border,
        borderWidth: 1,
      }}
    >
      <T kind="label" color={active ? colors.onPrimary : colors.text}>{label}</T>
    </ScalePress>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string; ref?: React.Ref<React.ComponentRef<typeof TextInput>> }) {
  const { colors } = useByoo();
  return (
    <View style={{ gap: 7 }}>
      <T kind="label">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        selectionColor={colors.primary}
        {...props}
        style={[
          {
            fontFamily: face.body,
            fontSize: 16,
            color: colors.text,
            minHeight: props.multiline ? 104 : 54,
            textAlignVertical: props.multiline ? 'top' : 'center',
            borderRadius: 16,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            paddingHorizontal: 16,
            paddingVertical: 13,
          },
          props.style,
        ]}
      />
    </View>
  );
}

export function Badge({ children, accent = 'lavender' }: React.PropsWithChildren<{ accent?: 'lavender' | 'citrus' | 'coral' }>) {
  const { colors } = useByoo();
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5, backgroundColor: colors[accent] }}>
      <T kind="mono" color={accent === 'lavender' ? colors.primaryDeep : colors.accentInk}>{children}</T>
    </View>
  );
}

export function ErrorLine({ message }: { message?: string }) {
  const { colors } = useByoo();
  return message ? <T accessibilityLiveRegion="polite" color={colors.error} kind="small">{message}</T> : null;
}

export function Status({ loading, error, empty, refresh }: { loading?: boolean; error?: string; empty?: string; refresh?: () => void }) {
  const { colors } = useByoo();
  if (error) {
    return (
      <Card>
        <ErrorLine message={error} />
        {refresh && (
          <Pressable accessibilityRole="button" onPress={refresh} style={[row, { minHeight: 44 }]}>
            <RotateCcw size={17} color={colors.primary} />
            <T kind="label" color={colors.primary}>Try again</T>
          </Pressable>
        )}
      </Card>
    );
  }
  if (loading) return <View accessibilityLabel="Loading" style={{ padding: 24 }}><ActivityIndicator color={colors.primary} /></View>;
  return empty ? (
    <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
      <Image accessible={false} source={require('../../assets/empty.webp')} style={{width:132,height:132,borderRadius:66,alignSelf:'center'}}/>
      <T color={colors.muted} style={{ textAlign: 'center', maxWidth: 280 }}>{empty}</T>
    </Card>
  ) : null;
}

export function Counter({ value, onChange, max = 40, min = 1, label = 'Quantity' }: { value: number; onChange: (value: number) => void; min?: number; max?: number; label?: string }) {
  const { colors } = useByoo();
  return (
    <View style={between}>
      <T kind="label">{label}</T>
      <View style={[row, { gap: 8 }]}>
        {[-1, 0, 1].map((n) =>
          n === 0 ? (
            <T key={n} kind="value" style={{ minWidth: 32, textAlign: 'center' }}>{value}</T>
          ) : (
            <ScalePress
              key={n}
              accessibilityRole="button"
              accessibilityLabel={n < 0 ? 'Decrease ' + label : 'Increase ' + label}
              disabled={n < 0 ? value <= min : value >= max}
              onPress={() => onChange(Math.max(min, Math.min(max, value + n)))}
              style={{
                width: 46,
                height: 46,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 999,
                backgroundColor: n > 0 ? colors.primary : colors.elevated,
                opacity: (n < 0 ? value <= min : value >= max) ? 0.38 : 1,
              }}
            >
              {n < 0 ? <Minus size={19} color={colors.text} /> : <Plus size={19} color={colors.onPrimary} />}
            </ScalePress>
          ),
        )}
      </View>
    </View>
  );
}

export function Pair({ label, value, primary }: { label: string; value: string; primary?: boolean }) {
  const { colors } = useByoo();
  return (
    <View style={[between, { alignItems: 'baseline' }]}>
      <T kind={primary ? 'label' : 'small'} color={primary ? colors.text : colors.muted} style={{ flex: 1 }}>{label}</T>
      <T kind={primary ? 'subhead' : 'mono'}>{value}</T>
    </View>
  );
}
