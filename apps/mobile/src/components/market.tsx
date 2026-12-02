import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowRight, ChevronRight, Clock3, ShoppingBasket } from 'lucide-react-native';
import { sectors, type Pool, type Product, type Quote } from '@byoo/contracts';
import { Button, Pair, T, between, row } from './ui';
import { ProgressBar } from './motion';
import { ProductPhoto } from './product-photo';
import { useByoo } from '@/lib/state';
import { money, remaining } from '@/lib/format';

export const sectorLabel = (id: string) => sectors.find(s => s.id === id)?.label || id;

export function AuthGate({ title = 'Sign in to continue', description, returnTo }: { title?: string; description: string; returnTo?: string }) {
  const { setLocal, colors } = useByoo();
  return <View style={[styles.account, { borderColor: colors.border }]}>
    <ShoppingBasket color={colors.primaryDeep} size={28} strokeWidth={1.6}/>
    <T kind="title">{title}</T><T color={colors.muted}>{description}</T>
    <Button label="Sign in with email" arrow onPress={() => { setLocal({ step: 'email' }); router.push({ pathname: '/onboarding', params: returnTo ? { returnTo } : {} }); }}/>
    <Pressable accessibilityRole="button" onPress={() => router.navigate('/discover')} style={styles.guest}>
      <T kind="label" color={colors.primaryDeep}>Browse the market</T><ArrowRight size={17} color={colors.primaryDeep}/>
    </Pressable>
  </View>;
}

export function QuoteRows({ quote }: { quote: Quote }) {
  const { colors } = useByoo();
  return <View style={{ gap: 9 }}>
    <Pair label="Retail equivalent" value={money(quote.retailTotal)}/>
    <Pair label="Wholesale subtotal" value={money(quote.wholesaleSubtotal)}/>
    <Pair label="Gross savings" value={money(quote.grossSavings)}/>
    <Pair label="Flat platform fee" value={money(quote.platformFee)}/>
    <View style={[styles.total, { borderColor: colors.border }]}><Pair label="Total payable" value={money(quote.totalPayable)} primary/></View>
    <View style={[styles.savings, { backgroundColor: colors.citrus }]}><T kind="label" color={colors.accentInk}>Net savings</T><T kind="label" color={colors.accentInk}>{money(quote.netSavings)}</T></View>
  </View>;
}

export function Pack({ product }: { product: Product }) {
  return <ProductPhoto product={product} style={styles.pack}/>;
}

export function PoolCard({ pool }: { pool: Pool }) {
  const { colors } = useByoo();
  return <Pressable accessibilityRole="button" accessibilityLabel={pool.product.name + ', ' + sectorLabel(pool.sector) + ', view pool'}
    onPress={() => router.push({ pathname: '/pool/[id]', params: { id: pool.id } })}
    style={({ pressed }) => [styles.pool, { opacity: pressed ? .72 : 1, borderColor: colors.border }]}>
    <View style={[row, { alignItems: 'flex-start', gap: 13 }]}>
      <ProductPhoto product={pool.product} style={styles.cover}/>
      <View style={{ flex: 1, gap: 4 }}><T kind="small" color={colors.muted}>{sectorLabel(pool.sector)} · {pool.product.unit}</T>
        <T kind="subhead">{pool.product.name}</T><T kind="label" color={colors.primaryDeep}>{money(pool.wholesalePrice)}</T></View>
      <ChevronRight size={18} color={colors.muted}/>
    </View>
    <ProgressBar fraction={pool.currentQuantity / Math.max(1, pool.targetMoq)}/>
    <View style={[between, { flexWrap: 'wrap', gap: 2 }]}><T kind="small">{pool.currentQuantity}/{pool.targetMoq} units · {pool.participants} buyers</T>
      <View style={[row, { gap: 4 }]}><Clock3 color={colors.muted} size={13}/><T kind="small" color={colors.muted}>{remaining(pool.expiresAt)}</T></View></View>
    {pool.distanceKm != null && <T kind="small" color={colors.muted}>{pool.distanceKm.toFixed(1)} km away</T>}
  </Pressable>;
}

const styles = StyleSheet.create({
  account: { gap: 11, paddingVertical: 19, borderTopWidth: 1, borderBottomWidth: 1 },
  guest: { ...row, alignSelf: 'center', minHeight: 44, gap: 6 },
  total: { paddingTop: 12, marginTop: 1, borderTopWidth: 1 },
  savings: { ...between, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  pack: { width: 66, height: 72, borderRadius: 9 },
  pool: { gap: 8, paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth },
  cover: { width: 76, height: 80, borderRadius: 10 },
});
