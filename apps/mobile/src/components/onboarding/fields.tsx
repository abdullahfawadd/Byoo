import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { Check, Mail, MapPin, Plus } from 'lucide-react-native';
import { sectors, type Category } from '@byoo/contracts';
import { face, T } from '@/components/ui';
import { useByoo } from '@/lib/state';

export function Sectors({ value, onChange }: { value: string; onChange: (sector: string) => void }) {
  const { colors } = useByoo();
  const { width, fontScale } = useWindowDimensions();
  const itemWidth = fontScale > 1.25 ? '48%' : (Math.min(560,width) - 61) / 3;
  return <View style={styles.options}>
    {sectors.map(({ id, label }) => {
      const active = value === id;
      return <Pressable key={id} testID={`onboarding-sector-${id}`} accessibilityRole="radio" accessibilityState={{ checked: active }}
        accessibilityLabel={label} onPress={() => onChange(id)} style={({ pressed }) => [styles.sector, {
          width: itemWidth, borderColor: active ? colors.primary : colors.border,
          backgroundColor: pressed ? colors.elevated : active ? colors.lavender : colors.surface,
        }]}>
        {active ? <Check size={17} color={colors.primaryDeep}/> : <MapPin size={17} color={colors.muted} strokeWidth={1.7}/>}
        <T kind="label" color={active ? colors.primaryDeep : colors.text} style={styles.sectorLabel}>{label}</T>
      </Pressable>;
    })}
  </View>;
}

export function PreferenceChoices({ categories, selected, onToggle }: { categories: Category[]; selected: string[]; onToggle: (id: string) => void }) {
  const { colors } = useByoo();
  return <View style={styles.options}>
    {categories.map(({ id, name }) => {
      const active = selected.includes(id);
      return <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{ checked: active }} onPress={() => onToggle(id)}
        style={({ pressed }) => [styles.preference, { backgroundColor: active ? colors.lavender : colors.surface, borderColor: active ? colors.primary : colors.border, opacity: pressed ? .68 : 1 }]}>
        {active ? <Check size={16} color={colors.primaryDeep}/> : <Plus size={16} color={colors.muted}/>}
        <T kind="label" color={active ? colors.primaryDeep : colors.text} style={{ flexShrink: 1 }}>{name}</T>
      </Pressable>;
    })}
  </View>;
}

export function EmailAddress({ value, onChange, onSubmit, editable }: { value: string; onChange: (email: string) => void; onSubmit: () => void; editable: boolean }) {
  const { colors } = useByoo();
  const [focused, setFocused] = useState(false);
  return <View style={styles.form}>
    <T kind="label">Email address</T>
    <View style={[styles.email, { borderColor: focused ? colors.primary : colors.border, backgroundColor: colors.surface }]}>
      <Mail color={colors.primaryDeep} size={19}/>
      <TextInput accessibilityLabel="Email address" autoComplete="email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
        maxLength={254} value={value} onChangeText={onChange} placeholder="you@example.com" placeholderTextColor={colors.muted}
        selectionColor={colors.primary} editable={editable} onSubmitEditing={onSubmit} returnKeyType="go"
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={[styles.emailInput, { color: colors.text }]}/>
    </View>
  </View>;
}

export function OtpCode({ value, onChange, onSubmit, editable }: { value: string; onChange: (code: string) => void; onSubmit: () => void; editable: boolean }) {
  const { colors } = useByoo();
  const [focused, setFocused] = useState(false);
  return <View style={styles.form}>
    <T kind="label">Verification code</T>
    <View style={styles.codeEntry}>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.codeSlots}>
        {Array.from({ length: 6 }, (_, index) => {
          const active = focused && index === Math.min(value.length, 5);
          return <View key={index} style={[styles.codeSlot, { borderColor: active ? colors.primary : colors.border, backgroundColor: value[index] ? colors.lavender : colors.surface }]}>
            <T kind="value" color={value[index] ? colors.primaryDeep : colors.muted} style={{ fontSize: 20 }}>{value[index] || '·'}</T>
          </View>;
        })}
      </View>
      <TextInput accessibilityLabel="Six-digit verification code" autoComplete="one-time-code"
        importantForAutofill="yes" keyboardType="number-pad" returnKeyType="done" maxLength={6} value={value}
        onChangeText={text => onChange(text.replace(/\D/g, '').slice(0, 6))} onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)} onSubmitEditing={onSubmit} editable={editable} caretHidden selectionColor="transparent"
        style={[StyleSheet.absoluteFill, styles.codeInput]}/>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  options: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 9 },
  sector: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 5, gap: 3, minHeight: 52, borderRadius: 16, borderWidth: 1 },
  sectorLabel: { textAlign: 'center' },
  preference: { flexDirection: 'row', minHeight: 48, alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 25, borderWidth: 1, maxWidth: '100%' },
  form: { gap: 8 },
  email: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, gap: 3, borderWidth: 1, borderRadius: 13 },
  emailInput: { flex: 1, minHeight: 56, paddingHorizontal: 11, paddingVertical: 10, fontFamily: face.body, fontSize: 17 },
  codeEntry: { position: 'relative' },
  codeSlots: { flexDirection: 'row', gap: 6 },
  codeSlot: { flex: 1, minHeight: 55, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 9 },
  codeInput: { color: 'transparent', fontSize: 17 },
});
