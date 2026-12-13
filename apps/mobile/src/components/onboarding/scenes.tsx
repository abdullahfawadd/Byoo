import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ArrowDown, ArrowUpRight, Check, CheckCheck, Eye, EyeOff, LockKeyhole, MapPin, Minus, Plus, ShoppingBag, ShoppingBasket, Store } from 'lucide-react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { T, between, row } from '@/components/ui';
import { money, riceExample } from '@/lib/format';
import { useByoo } from '@/lib/state';

const enterDot = FadeIn.duration(135);
const enterValue = FadeInDown.duration(170).withInitialValues({ opacity: 0, transform: [{ translateY: 4 }] });
const goal = 40;
const neighbours = 38;
const maxContribution = goal - neighbours;

export function WelcomeArt() {
  const { width, height } = useWindowDimensions();
  // Both dimensions must override Metro's intrinsic square image on Android.
  const size = Math.max(1, Math.min(width - 44, Math.round(height * 0.44), 440));
  return <Image source={require('../../../assets/welcome.webp')} accessibilityLabel="A shopper carrying groceries in Islamabad" resizeMode="contain" style={{width:size,height:size,alignSelf:'center',borderRadius:26,borderTopLeftRadius:96,borderTopRightRadius:96}}/>;
}
export function RetailArt() {
  const { colors } = useByoo();
  const [pooled, setPooled] = useState(false);
  const unit = riceExample(1);
  return <View style={[styles.quote, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <Image accessible={false} source={require('../../../assets/retail.webp')} style={{ width: 158, height: 158, alignSelf: 'center', borderRadius: 80 }}/>
    <View style={styles.quoteBody}>
      <View style={[row, { gap: 8 }]}><ShoppingBag size={16} color={colors.primaryDeep}/><T kind="mono" color={colors.muted}>ONE 5 KG BAG · EXAMPLE</T></View>
      <T accessibilityLiveRegion="polite" kind="hero" style={styles.priceAmount}>{money(pooled ? unit.totalPayable : unit.retailTotal)}</T>
      <T kind="small" color={colors.muted}>{pooled ? 'Wholesale price plus the Rs 40 order fee.' : 'The price of buying the bag at retail.'}</T>
      <View accessibilityRole="tablist" style={[row, { gap: 6 }]}>{['Retail', 'In a pool'].map((label, index) => {
        const selected = pooled === Boolean(index);
        return <Pressable accessibilityRole="tab" accessibilityState={{ selected }} key={label} onPress={() => setPooled(Boolean(index))}
          style={({ pressed }) => [styles.priceMode, { backgroundColor: selected ? colors.lavender : colors.elevated, borderColor: selected ? colors.primary : colors.elevated, opacity: pressed ? .75 : 1 }]}>
          <T kind="label" color={selected ? colors.primaryDeep : colors.text}>{label}</T></Pressable>;
      })}</View>
    </View>
  </View>;
}

type QuantityProps = { label: string; value: number; min: number; max: number; onChange: (value: number) => void };

function Quantity({ label, value, min, max, onChange }: QuantityProps) {
  const { colors } = useByoo();
  return <View style={styles.quantity}>
    <T kind="label" style={{ flex: 1 }}>{label}</T>
    <View style={[row, { gap: 4 }]}>
      {[-1, 0, 1].map(change => {
        if (change === 0) return <T key={change} kind="value" style={styles.quantityValue}>{value}</T>;
        const next = value + change;
        const disabled = next < min || next > max;
        const Icon = change < 0 ? Minus : Plus;
        return <Pressable key={change} accessibilityRole="button" accessibilityLabel={`${change < 0 ? 'Decrease' : 'Increase'} ${label.toLowerCase()}`}
          accessibilityState={{ disabled }} disabled={disabled} onPress={() => onChange(next)}
          style={({ pressed }) => [styles.quantityButton, { opacity: disabled ? .40 : pressed ? .7 : 1, backgroundColor: change > 0 ? colors.coral : colors.elevated }]}>
          <Icon size={19} color={change > 0 ? colors.accentInk : colors.text}/>
        </Pressable>;
      })}
    </View>
  </View>;
}

export function PoolDemo({ contribution, onChange }: { contribution: number; onChange: (units: number) => void }) {
  const { colors, reduced } = useByoo();
  const count = neighbours + contribution;
  const reached = count === goal;
  return <View style={[styles.panel, { backgroundColor: colors.lavender }]}>
    <View style={[between, { alignItems: 'flex-start' }]}>
      <View style={{ flex: 1 }}>
        <T kind="mono" color={colors.primaryDeep}>EXAMPLE POOL</T>
        <T kind="hero" style={styles.poolNumber}>{count}<T kind="subhead" color={colors.muted}> / {goal} bags</T></T>
      </View>
      <View accessible accessibilityLabel={reached ? 'Target reached' : 'Pool forming'} style={[styles.achievement, { backgroundColor: reached ? colors.citrus : colors.surface }]}>
        {reached ? <Check size={22} color={colors.accentInk}/> : <ShoppingBasket size={22} color={colors.primaryDeep}/>}
      </View>
    </View>
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: 5 }, (_, line) => <View key={line} style={styles.dotRow}>
        {Array.from({ length: 8 }, (_, column) => {
          const index = line * 8 + column;
          return <View key={index} style={styles.dotCell}>
            <View style={[styles.dot, { backgroundColor: index < neighbours ? colors.primary : colors.surface, borderColor: index < neighbours ? colors.primary : colors.primary + '55' }]}>
              {index >= neighbours && index < count && <Animated.View entering={reduced ? undefined : enterDot} style={[StyleSheet.absoluteFill, { backgroundColor: colors.coral }]}/>}
            </View>
          </View>;
        })}
      </View>)}
    </View>
    <View style={styles.legend}>
      <Legend color={colors.primary} text="Neighbours"/>
      <Legend color={colors.coral} text="Your bags"/>
      <Legend color={colors.surface} border={colors.primary + '88'} text="Open"/>
    </View>
    <View style={[styles.controls, { borderColor: colors.primary + '33' }]}>
      <Quantity label="Your contribution" value={contribution} min={0} max={maxContribution} onChange={onChange}/>
      <T accessibilityLiveRegion="polite" kind="small" color={colors.primaryDeep}>{reached ? 'Target reached. Checkout can open.' : `${goal - count} ${goal - count === 1 ? 'bag' : 'bags'} to go`}</T>
    </View>
  </View>;
}

function Legend({ color, text, border }: { color: string; text: string; border?: string }) {
  const { colors } = useByoo();
  return <View style={[row, { gap: 5 }]}><View accessible={false} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color, borderColor: border ?? color, borderWidth: 1 }}/><T kind="small" color={colors.muted}>{text}</T></View>;
}

export function SavingsDemo({ quantity, onChange }: { quantity: number; onChange: (bags: number) => void }) {
  const { colors, reduced } = useByoo();
  const quote = riceExample(quantity);
  const lines = [
    ['Retail total', quote.retailTotal],
    ['Wholesale subtotal', quote.wholesaleSubtotal],
    ['Platform fee', quote.platformFee],
    ['Pool total', quote.totalPayable],
  ] as const;
  return <View style={[styles.quote, { borderColor: colors.border, backgroundColor: colors.surface }]}>
    <View style={[styles.savings, { backgroundColor: colors.citrus }]}>
      <View style={{ flex: 1 }} accessibilityLiveRegion="polite" accessible accessibilityLabel={`You save ${money(quote.netSavings)}`}>
        <T kind="label" color={colors.accentInk}>You save</T>
        <Animated.View key={quantity} entering={reduced ? undefined : enterValue}><T kind="hero" color={colors.accentInk} style={styles.priceAmount}>{money(quote.netSavings)}</T></Animated.View>
      </View>
      <ArrowDown size={29} color={colors.accentInk} strokeWidth={1.6}/>
    </View>
    <View style={styles.quoteBody}>
      <View style={{ gap: 3 }}><T kind="subhead">Basmati rice</T><T kind="small" color={colors.muted}>5 kg per bag</T></View>
      <Quantity label="Bags" value={quantity} min={1} max={goal} onChange={onChange}/>
      <View style={[styles.quoteLines, { borderColor: colors.border }]}>
        {lines.map(([label, amount]) => <View key={label} style={[between, { alignItems: 'baseline' }]}>
          <T kind={label === 'Pool total' ? 'label' : 'small'} color={label === 'Pool total' ? colors.text : colors.muted} style={{ flex: 1 }}>{label}</T>
          <T kind="mono" style={{ textAlign: 'right' }}>{money(amount)}</T>
        </View>)}
      </View>
    </View>
  </View>;
}

const instructionRows = [
  { title: 'Find a pool', description: 'See what your sector is buying.', icon: MapPin },
  { title: 'Pledge your bags', description: 'Choose a quantity and review the price.', icon: ShoppingBasket },
  { title: 'Pay and collect', description: 'When the pool hits its target, check out and follow your order in My Pools.', icon: Store },
];

export function HowItWorks() {
  const { colors } = useByoo();
  return <View style={[styles.outline, { borderColor: colors.border }]}>{instructionRows.map(({ title, description, icon: Icon }, index) =>
    <View key={title} style={[styles.instruction, { borderColor: colors.border, borderBottomWidth: index === instructionRows.length - 1 ? 0 : 1 }]}>
      <View style={[styles.instructionIcon, { backgroundColor: colors.lavender }]}><Icon size={22} color={colors.primaryDeep}/></View>
      <View style={{ flex: 1, gap: 4 }}><T kind="label">{title}</T><T kind="small" color={colors.muted}>{description}</T></View>
    </View>
  )}</View>;
}

export function ProtectionArt() {
  return <View style={styles.protection}>
    <Image source={require('../../../assets/payment.webp')} accessible={false} style={{width:104,height:104,borderRadius:32}}/>
    <View style={{ flex: 1, gap: 6 }}><T kind="mono" color="#f3e1b6">Stripe sandbox</T><T kind="subhead" color="#f4f1ea">Test payments only</T></View>
  </View>;
}

export function HubArt() {
  const { colors } = useByoo();
  const [revealed, setRevealed] = useState(false);
  const Toggle = revealed ? EyeOff : Eye;
  return <View style={[styles.panel, { backgroundColor: colors.lavender }]}>
    <View style={between}><View style={[row, { flex: 1 }]}><Store size={24} color={colors.primaryDeep}/><T kind="label" style={{ flex: 1 }}>Your collection pass</T></View><LockKeyhole size={19} color={colors.primaryDeep}/></View>
    <View style={styles.passSlots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {'2746'.split('').map((digit, index) => <View key={index} style={[styles.passSlot, { backgroundColor: colors.surface }]}>
        {revealed ? <T kind="value">{digit}</T> : <View style={[styles.passDot, { backgroundColor: colors.primary }]}/>}</View>)}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={revealed ? 'Hide practice code' : 'Reveal practice code'} onPress={() => setRevealed(!revealed)}
      style={({ pressed }) => [row, { minHeight: 44, opacity: pressed ? .65 : 1 }]}><Toggle size={17} color={colors.primaryDeep}/><T kind="label" color={colors.primaryDeep}>{revealed ? 'Hide practice code' : 'Reveal practice code'}</T></Pressable>
    <T accessibilityLiveRegion="polite" kind="small" color={colors.muted}>{revealed ? 'Practice code 2746. Your own code appears after hub inspection.' : 'Try a sample collection pass.'}</T>
  </View>;
}

export function LocationCard({ sector }: { sector: string }) {
  const { colors } = useByoo();
  return <View style={[styles.outline, { borderColor: colors.border }]}>
    <View style={styles.instruction}>
      <View style={[styles.instructionIcon, { backgroundColor: colors.lavender }]}><MapPin size={24} color={colors.primaryDeep}/></View>
      <View style={{ flex: 1, gap: 4 }}><T kind="label">{sector}, Islamabad</T><T kind="small" color={colors.muted}>Your selected sector</T></View>
    </View>
  </View>;
}

export function ReadyArt({ sector, hasProfile }: { sector: string; hasProfile: boolean }) {
  const { colors } = useByoo();
  return <View style={[styles.ready, { backgroundColor: colors.citrus }]}>
    <View style={[styles.readyGlyph, { borderColor: colors.accentInk + '30' }]}><CheckCheck color={colors.accentInk} size={51} strokeWidth={1.5}/></View>
    <View style={[between, { alignItems: 'flex-end' }]}>
      <View style={{ flex: 1, gap: 4 }}><T kind="mono" color={colors.accentInk}>{hasProfile ? 'PROFILE SAVED' : 'YOUR NEIGHBOURHOOD'}</T><T kind="subhead" color={colors.accentInk}>{sector}</T></View>
      <ArrowUpRight size={29} color={colors.accentInk} strokeWidth={1.6}/>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  stage: { borderRadius: 24, backgroundColor: '#e9eef4', overflow: 'hidden' },
  photoLabel: { ...row, gap: 6, position: 'absolute', bottom: 13, left: 13, backgroundColor: 'rgba(24, 23, 21, 0.85)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  photoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#f2a68a' },
  priceMode: { flex: 1, minHeight: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 9 },
  priceAmount: { fontSize: 34, lineHeight: 42, letterSpacing: -1.7 },
  panel: { borderRadius: 16, padding: 18, gap: 13 },
  poolNumber: { marginTop: 3, fontSize: 36, lineHeight: 45 },
  achievement: { width: 45, height: 45, borderRadius: 23, justifyContent: 'center', alignItems: 'center' },
  dots: { gap: 6 },
  dotRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  dotCell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: '100%', maxWidth: 24, aspectRatio: 1, borderRadius: 50, borderWidth: 1, overflow: 'hidden' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 15, rowGap: 4, marginTop: 1 },
  controls: { gap: 6, borderTopWidth: 1, paddingTop: 8 },
  quantity: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  quantityValue: { minWidth: 34, textAlign: 'center', fontVariant: ['tabular-nums'] },
  quantityButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  quote: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  savings: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 19, paddingVertical: 14 },
  quoteBody: { padding: 17, gap: 10 },
  quoteLines: { paddingTop: 11, borderTopWidth: 1, gap: 9 },
  outline: { borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  instruction: { padding: 15, flexDirection: 'row', alignItems: 'center', gap: 13 },
  instructionIcon: { width: 45, height: 45, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  protection: { flexDirection: 'row', gap: 16, alignItems: 'center', padding: 18, borderRadius: 28, backgroundColor: '#13513c' },
  protectionIcon: { height: 70, width: 70, borderRadius: 22, borderWidth: 1, borderColor: '#262f42', justifyContent: 'center', alignItems: 'center' },
  passSlots: { flexDirection: 'row', gap: 9 },
  passSlot: { flex: 1, height: 56, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  passDot: { width: 10, height: 10, borderRadius: 5 },
  ready: { borderRadius: 26, padding: 19, gap: 21 },
  readyGlyph: { alignSelf: 'center', width: 106, height: 106, borderRadius: 53, alignItems: 'center', justifyContent: 'center', borderWidth: 1, marginVertical: 8 },
});

const scenes: Record<string, number> = {
  together: require('../../../assets/pool.webp'),
  savings: require('../../../assets/savings.webp'),
  how: require('../../../assets/neighbours.webp'),
  hub: require('../../../assets/hub.webp'),
  location: require('../../../assets/location.webp'),
  ready: require('../../../assets/ready.webp'),
  email: require('../../../assets/profile.webp'),
};

export function SceneArt({ step }: { step: string }) {
  const source = scenes[step];
  if (!source) return null;
  const size = ['together', 'savings', 'email'].includes(step) ? 138 : 210;
  return <Image accessible={false} source={source}
    style={{width:size,height:size,alignSelf:'center',borderRadius:size/4,borderTopLeftRadius:size/2,borderTopRightRadius:size/2}}/>;
}
