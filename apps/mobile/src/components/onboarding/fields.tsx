import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { Check, MapPin, Plus } from 'lucide-react-native';
import { sectors, type Category } from '@byoo/contracts';
import { face, T } from '@/components/ui';
import { useByoo } from '@/lib/state';

export function Sectors({ value, onChange }: { value: string; onChange: (sector: string) => void }) {
  const { colors } = useByoo();
  const { width, fontScale } = useWindowDimensions();
  const itemWidth = width < 350 || fontScale > 1.25 ? '48%' : '31.5%';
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

export function PhoneNumber({ value, onChange, onSubmit, editable }: { value: string; onChange: (phone: string) => void; onSubmit: () => void; editable: boolean }) {
  const { colors } = useByoo();
  const [focused, setFocused] = useState(false);
  return <View style={styles.form}>
    <T kind="label">Pakistan mobile number</T>
    <View style={[styles.phone, { borderColor: focused ? colors.primary : colors.border, backgroundColor: colors.surface }]}>
      <T kind="mono" color={colors.primaryDeep} style={[styles.prefix, { borderColor: colors.border }]}>+92</T>
      <TextInput accessibilityLabel="Pakistan mobile number, country code plus 92" autoComplete="tel-national" keyboardType="phone-pad"
        maxLength={20} value={value} onChangeText={onChange} placeholder="300 1234567" placeholderTextColor={colors.muted}
        selectionColor={colors.primary} editable={editable} onSubmitEditing={onSubmit} returnKeyType="go"
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={[styles.phoneInput, { color: colors.text }]}/>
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
      <TextInput accessibilityLabel="Six-digit verification code" autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        importantForAutofill="yes" keyboardType="number-pad" returnKeyType="done" maxLength={6} value={value}
        onChangeText={text => onChange(text.replace(/\D/g, '').slice(0, 6))} onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)} onSubmitEditing={onSubmit} editable={editable} caretHidden selectionColor="transparent"
        style={[StyleSheet.absoluteFill, styles.codeInput]}/>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  options: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 9 },
  sector: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 12, gap: 6, minHeight: 72, borderRadius: 16, borderWidth: 1 },
  sectorLabel: { textAlign: 'center' },
  preference: { flexDirection: 'row', minHeight: 48, alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 25, borderWidth: 1, maxWidth: '100%' },
  form: { gap: 8 },
  phone: { flexDirection: 'row', alignItems: 'center', gap: 3, borderWidth: 1, borderRadius: 16 },
  prefix: { paddingHorizontal: 14, borderRightWidth: 1, fontSize: 15, lineHeight: 23 },
  phoneInput: { flex: 1, minHeight: 58, paddingHorizontal: 11, paddingVertical: 10, fontFamily: face.body, fontSize: 17 },
  codeEntry: { position: 'relative' },
  codeSlots: { flexDirection: 'row', gap: 6 },
  codeSlot: { flex: 1, minHeight: 55, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 9 },
  codeInput: { color: 'transparent', fontSize: 17 },
});
