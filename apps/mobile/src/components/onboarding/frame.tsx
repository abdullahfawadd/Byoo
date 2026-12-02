import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight } from 'lucide-react-native';
import Animated, { Easing, FadeInDown } from 'react-native-reanimated';
import { Mark, T } from '@/components/ui';
import { type Step, useByoo } from '@/lib/state';

const reveal = FadeInDown.duration(230).easing(Easing.bezier(.23, 1, .32, 1)).withInitialValues({ opacity: 0, transform: [{ translateY: 7 }] });

const chapters: { name: string; steps: readonly Step[] }[] = [
  { name: 'The idea', steps: ['welcome', 'retail', 'together', 'savings'] },
  { name: 'How it works', steps: ['how', 'protection', 'hub'] },
  { name: 'Your neighbourhood', steps: ['preferences', 'sector', 'location'] },
  { name: 'Your account', steps: ['email', 'otp', 'profile', 'ready'] },
];

type Action = { label: string; onPress: () => void };

type FrameProps = React.PropsWithChildren<{
  step: Step;
  title: string;
  description: string;
  primary: Action;
  secondary?: Action;
  topAction?: Action;
  onBack?: () => void;
  busy: boolean;
  disabled?: boolean;
  error: string;
  lead?: React.ReactNode;
}>;

export function OnboardingFrame({ step, title, description, primary, secondary, topAction, onBack, busy, disabled, error, lead, children }: FrameProps) {
  const { colors, reduced } = useByoo();
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const chapter = chapters.findIndex(group => group.steps.includes(step));
  const first = step === 'welcome';
  const compact = width < 365 || fontScale > 1.25;
  const titleSize = first ? (compact ? 41 : 49) : (compact ? 32 : 39);

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]}>
    <View style={[styles.column, styles.header]}>
      <View style={styles.headerRow}>
        {onBack ? <Pressable
          accessibilityRole="button" accessibilityLabel="Back" accessibilityState={{ disabled: busy }} disabled={busy}
          onPress={onBack} style={({ pressed }) => [styles.back, { borderColor: colors.border, backgroundColor: pressed ? colors.elevated : colors.surface }]}
        ><ArrowLeft size={21} color={colors.text}/></Pressable> : <View style={styles.wordmark} accessible accessibilityLabel="Byoo">
          <Mark size={30}/><T kind="title" style={{ fontSize: 27, letterSpacing: -2.5 }}>byoo</T>
        </View>}
        {topAction && <Pressable accessibilityRole="button" disabled={busy} onPress={topAction.onPress}
          style={({ pressed }) => [styles.textAction, { opacity: pressed ? .62 : 1 }]}>
          <T kind="label" color={colors.primaryDeep}>{topAction.label}</T>
        </Pressable>}
      </View>
      {!first && <View style={styles.progress} accessible accessibilityLabel={`${chapters[chapter].name}, chapter ${chapter + 1} of ${chapters.length}`}>
        {chapters.map(({ name, steps }, index) => {
          const active = index === chapter;
          const fill = index < chapter ? 100 : active ? ((steps.indexOf(step) + 1) / steps.length) * 100 : 0;
          return <View key={name} style={[styles.track, { backgroundColor: colors.border }]}>
            <View style={[styles.fill, { width: `${fill}%`, backgroundColor: colors.primary }]}/>
          </View>;
        })}
      </View>}
    </View>

    <ScrollView key={step} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.column, styles.body]}>
      <Animated.View entering={reduced ? undefined : reveal} style={[styles.content, first && styles.welcomeContent]}>
        {lead}
        <View style={styles.intro}>
          {first && <T kind="mono" color={colors.primaryDeep} style={styles.chapter}>Islamabad neighbourhood market</T>}
          {!first && <T kind="mono" color={colors.primaryDeep} style={styles.chapter}>{chapters[chapter].name}</T>}
          <T accessibilityRole="header" kind="hero" style={{ fontSize: titleSize, lineHeight: Math.round(titleSize * 1.12), letterSpacing: first ? -3 : -2 }}>{title}</T>
          <T color={colors.muted} style={styles.description}>{description}</T>
        </View>
        {children}
      </Animated.View>
    </ScrollView>

    <View style={[styles.column, styles.footer, { paddingBottom: Math.max(12, insets.bottom) }]}>
      {error ? <T accessibilityRole="alert" accessibilityLiveRegion="polite" color={colors.error} kind="small">{error}</T> : null}
      <Pressable testID={`onboarding-${step}`} accessibilityRole="button" accessibilityLabel={primary.label}
        accessibilityState={{ busy, disabled: Boolean(busy || disabled) }} disabled={busy || disabled} onPress={primary.onPress}
        style={({ pressed }) => [styles.primary, { backgroundColor: colors.primary, opacity: disabled ? .46 : pressed ? .83 : 1, transform: [{ scale: pressed && !reduced ? .98 : 1 }] }]}>
        <T kind="label" color={colors.onPrimary} style={styles.primaryLabel}>{primary.label}</T>
        <View style={[styles.arrow, { backgroundColor: colors.onPrimary + '24' }]}>
          {busy ? <ActivityIndicator size="small" color={colors.onPrimary}/> : <ArrowRight size={20} color={colors.onPrimary}/>}
        </View>
      </Pressable>
      {secondary && <Pressable accessibilityRole="button" disabled={busy} onPress={secondary.onPress}
        style={({ pressed }) => [styles.secondary, { opacity: pressed ? .62 : 1 }]}>
        <T kind="label" color={colors.muted} style={styles.secondaryLabel}>{secondary.label}</T>
      </Pressable>}
    </View>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 22 },
  header: { paddingTop: 6, paddingBottom: 9, gap: 11 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  back: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  textAction: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 4, marginLeft: 'auto' },
  progress: { flexDirection: 'row', gap: 6 },
  track: { height: 3, flex: 1, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  body: { flexGrow: 1, paddingTop: 15, paddingBottom: 18 },
  content: { gap: 20 },
  welcomeContent: { flexGrow: 1, justifyContent: 'center', gap: 18 },
  intro: { gap: 9, alignItems: 'flex-start' },
  chapter: { textTransform: 'uppercase', letterSpacing: 1.05, fontSize: 11 },
  description: { fontSize: 15, maxWidth: 420 },
  footer: { paddingTop: 6, gap: 2 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 55, borderRadius: 13, paddingVertical: 7, paddingLeft: 18, paddingRight: 9, gap: 12 },
  primaryLabel: { flex: 1, fontSize: 15 },
  arrow: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  secondary: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 15 },
  secondaryLabel: { textAlign: 'center' },
});
