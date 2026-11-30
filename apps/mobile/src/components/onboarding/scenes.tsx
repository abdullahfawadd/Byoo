import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ArrowDown, ArrowUpRight, Check, CheckCheck, LockKeyhole, MapPin, Minus, Plus, ShoppingBag, ShoppingBasket, Store, Wheat } from 'lucide-react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Mark, T, between, row } from '@/components/ui';
import { money, riceExample } from '@/lib/format';
import { useByoo } from '@/lib/state';

const enterDot = FadeIn.duration(135);
const enterValue = FadeInDown.duration(170).withInitialValues({ opacity: 0, transform: [{ translateY: 4 }] });
const goal = 40;
const neighbours = 26;
const maxContribution = goal - neighbours;

export function WelcomeArt() {
  const { colors } = useByoo();
  const { height } = useWindowDimensions();
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.stage, { height: height < 720 ? 214 : 282 }]}>
    <View style={styles.blueGrid}>
      {[-72, -24, 24, 72, 120, 168, 216, 264, 312, 360, 408, 456].map(left => <View key={left} style={[styles.gridRule, { left }]} />)}
      {[4, 52, 100, 148, 196, 244, 292].map(top => <View key={top} style={[styles.gridRule, styles.horizontalRule, { top }]} />)}
    </View>
    <View style={[styles.orbit, { borderColor: '#A69CFF80', transform: [{ rotate: '-32deg' }] }]}/>
    <View style={[styles.orbit, { borderColor: '#A69CFF80', transform: [{ rotate: '32deg' }] }]}/>
    <View style={[styles.cornerGlyph, styles.storeGlyph, { backgroundColor: colors.citrus }]}><Store color={colors.accentInk} size={31} strokeWidth={1.7}/></View>
    <View style={styles.centerGlyph}><ShoppingBasket color="#F4F3FF" size={75} strokeWidth={1.5}/><View style={[styles.basketSpark, { backgroundColor: colors.citrus }]}/></View>
    <View style={[styles.cornerGlyph, styles.bagGlyph, { backgroundColor: colors.coral }]}><ShoppingBag color={colors.accentInk} size={29} strokeWidth={1.8}/></View>
    <View style={styles.stageMark}><Mark color="#F4F3FF" size={25}/></View>
  </View>;
}

export function RetailArt() {
  const { colors, darkMode } = useByoo();
  const unit = riceExample(1);
  return <View style={[styles.receiptStage, { backgroundColor: darkMode ? '#3a292c' : '#fde6de' }]}>
    <View style={[styles.priceBacking, { backgroundColor: colors.coral }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Wheat size={80} color={colors.accentInk} strokeWidth={1.3}/></View>
    <View style={[styles.priceTicket, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[row, { gap: 8 }]}><ShoppingBag size={16} color={colors.primaryDeep}/><T kind="mono" color={colors.muted}>BASMATI RICE · 5 KG</T></View>
      <View style={[styles.ticketRule, { borderColor: colors.border }]}/>
      <T kind="small" color={colors.muted}>Retail, one bag</T>
      <T kind="hero" style={styles.priceAmount}>{money(unit.retailTotal)}</T>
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
    <View style={styles.protectionIcon}><LockKeyhole color="#E8E4FF" size={45} strokeWidth={1.45}/></View>
    <View style={{ flex: 1, gap: 6 }}><T kind="mono" color="#C9C3FF">SIMULATED CHECKOUT</T><T kind="subhead" color="#F4F3FF">Hold → Release or refund</T></View>
  </View>;
}

export function HubArt() {
  const { colors } = useByoo();
  return <View style={[styles.panel, { backgroundColor: colors.lavender }]}>
    <View style={between}><View style={[row, { flex: 1 }]}><Store size={24} color={colors.primaryDeep}/><T kind="label" style={{ flex: 1 }}>Your collection pass</T></View><LockKeyhole size={19} color={colors.primaryDeep}/></View>
    <View style={styles.passSlots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: 4 }, (_, index) => <View key={index} style={[styles.passSlot, { backgroundColor: colors.surface }]}><View style={[styles.passDot, { backgroundColor: colors.primary }]}/></View>)}
    </View>
    <T kind="small" color={colors.muted}>Available after your order passes inspection at the hub.</T>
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
  stage: { borderRadius: 30, backgroundColor: '#5144E8', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  blueGrid: { position: 'absolute', inset: 0, transform: [{ rotate: '-14deg' }, { scale: 1.2 }] },
  gridRule: { position: 'absolute', top: -70, bottom: -70, width: 1, backgroundColor: '#A69CFF45' },
  horizontalRule: { left: -70, right: -70, bottom: undefined, width: undefined, height: 1 },
  orbit: { position: 'absolute', width: '85%', height: '45%', borderRadius: '50%', borderWidth: 1 },
  cornerGlyph: { position: 'absolute', height: 63, width: 63, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  storeGlyph: { top: '14%', left: '11%', transform: [{ rotate: '-12deg' }] },
  bagGlyph: { bottom: '15%', right: '11%', transform: [{ rotate: '12deg' }] },
  centerGlyph: { width: 130, height: 130, borderRadius: 65, justifyContent: 'center', alignItems: 'center', backgroundColor: '#32249e', borderColor: '#B4ADFF', borderWidth: 1 },
  basketSpark: { position: 'absolute', width: 9, height: 9, borderRadius: 5, top: 29, right: 35 },
  stageMark: { position: 'absolute', right: 16, top: 16 },
  receiptStage: { padding: 23, borderRadius: 25, overflow: 'hidden', minHeight: 208, alignItems: 'flex-end', justifyContent: 'center' },
  priceBacking: { position: 'absolute', left: 22, top: 20, bottom: 20, width: 141, borderRadius: 20, justifyContent: 'center', alignItems: 'center', transform: [{ rotate: '-9deg' }] },
  priceTicket: { minWidth: '71%', maxWidth: '94%', padding: 16, borderRadius: 16, borderWidth: 1, gap: 4 },
  ticketRule: { borderBottomWidth: 1, borderStyle: 'dashed', marginVertical: 8 },
  priceAmount: { fontSize: 34, lineHeight: 42, letterSpacing: -1.7 },
  panel: { borderRadius: 25, padding: 18, gap: 13 },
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
  quote: { borderWidth: 1, borderRadius: 25, overflow: 'hidden' },
  savings: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 19, paddingVertical: 14 },
  quoteBody: { padding: 17, gap: 10 },
  quoteLines: { paddingTop: 11, borderTopWidth: 1, gap: 9 },
  outline: { borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  instruction: { padding: 15, flexDirection: 'row', alignItems: 'center', gap: 13 },
  instructionIcon: { width: 45, height: 45, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  protection: { flexDirection: 'row', gap: 14, alignItems: 'center', padding: 19, borderRadius: 24, backgroundColor: '#33279c' },
  protectionIcon: { height: 70, width: 70, borderRadius: 22, borderWidth: 1, borderColor: '#A69CFF72', justifyContent: 'center', alignItems: 'center' },
  passSlots: { flexDirection: 'row', gap: 9 },
  passSlot: { flex: 1, height: 56, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  passDot: { width: 10, height: 10, borderRadius: 5 },
  ready: { borderRadius: 26, padding: 19, gap: 21 },
  readyGlyph: { alignSelf: 'center', width: 106, height: 106, borderRadius: 53, alignItems: 'center', justifyContent: 'center', borderWidth: 1, marginVertical: 8 },
});
