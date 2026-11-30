import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowUpRight, MapPin } from 'lucide-react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Pool } from '@byoo/contracts';
import { gridCount, money } from '@/lib/format';
import { sectorLabel } from './market';
import { between, row, T } from './ui';

export function DiscoveryHero({ pool, open }: { pool: Pool; open: () => void }) {
  const filled = gridCount(pool.currentQuantity, pool.targetMoq);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Featured pool, ${pool.product.name}, ${pool.currentQuantity} of ${pool.targetMoq} units pledged`} onPress={open} style={({ pressed }) => [styles.surface, { opacity: pressed ? .9 : 1 }]}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 360 230" preserveAspectRatio="xMidYMid slice" accessible={false}>
        <Defs><LinearGradient id="featured-market" x1="0%" y1="80%" x2="100%" y2="0%"><Stop offset="0" stopColor="#272178"/><Stop offset="1" stopColor="#5144E8"/></LinearGradient></Defs>
        <Rect width={360} height={230} fill="url(#featured-market)"/>
        <Circle cx={333} cy={72} r={110} stroke="#BEB7FF" strokeOpacity={.17} fill="none"/>
        <Circle cx={333} cy={72} r={87} stroke="#BEB7FF" strokeOpacity={.19} fill="none"/>
      </Svg>
    </View>
    <View style={[between, { alignItems: 'flex-start' }]}>
      <View style={styles.place}><MapPin size={14} color="#E0F67C"/><T kind="mono" color="#F4F3FF">{sectorLabel(pool.sector)}</T></View>
      <View style={styles.arrow}><ArrowUpRight size={20} color="#FFFFFF"/></View>
    </View>
    <View style={[between, { alignItems: 'center', gap: 16 }]}>
      <View style={{ flex: 1, gap: 7 }}>
        <T kind="title" color="#FFFFFF" style={{ fontSize: 24, lineHeight: 30 }}>{pool.product.name}</T>
        <T kind="mono" color="#F4F3FF">{money(pool.wholesalePrice)} / {pool.product.unit}</T>
      </View>
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.matrix}>
        {Array.from({ length: 40 }, (_, index) => <View key={index} style={[styles.dot, { backgroundColor: index < filled ? '#D9F36A' : '#8278DC' }]}/>)}
      </View>
    </View>
    <View style={styles.footer}>
      <T kind="small" color="#F4F3FF">{pool.currentQuantity} of {pool.targetMoq} units pledged</T>
      <T kind="label" color="#E0F67C">View pool</T>
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  surface: { backgroundColor: '#30298E', borderRadius: 24, padding: 18, overflow: 'hidden', gap: 14 },
  place: { ...row, borderColor: '#AAA1FF', borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, gap: 6 },
  arrow: { borderColor: '#AAA1FF', borderWidth: 1, borderRadius: 20, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  matrix: { flexDirection: 'row', flexWrap: 'wrap', width: 91, columnGap: 5, rowGap: 6, justifyContent: 'flex-end' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  footer: { ...between, paddingTop: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#AAA1FF', flexWrap: 'wrap' },
});
