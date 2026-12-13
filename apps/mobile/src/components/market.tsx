import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowRight, ChevronRight, Clock3 } from 'lucide-react-native';
import { sectors, type Pool, type Product, type Quote } from '@byoo/contracts';
import { Button, Pair, T, between, row } from './ui';
import { SharedBasketIllustration } from './illustrations';
import { ProgressBar, ScalePress } from './motion';
import { ProductPhoto } from './product-photo';
import { useByoo } from '@/lib/state';
import { money, remaining } from '@/lib/format';

export const sectorLabel = (id: string) => sectors.find(s => s.id === id)?.label || id;

export function AuthGate({ title = 'Sign in to continue', description, returnTo }: { title?: string; description: string; returnTo?: string }) {
  const { setLocal, colors } = useByoo();
  return (
    <View style={[styles.account, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <SharedBasketIllustration height={175} />
      <T kind="title">{title}</T>
      <T color={colors.muted}>{description}</T>
      <Button
        label="Sign in with email"
        arrow
        onPress={() => {
          setLocal({ step: 'email' });
          router.push({ pathname: '/onboarding', params: returnTo ? { returnTo } : {} });
        }}
      />
      <Pressable accessibilityRole="button" onPress={() => router.navigate('/discover')} style={styles.guest}>
        <T kind="label" color={colors.primaryDeep}>Browse the market</T>
        <ArrowRight size={17} color={colors.primaryDeep} />
      </Pressable>
    </View>
  );
}

export function QuoteRows({ quote }: { quote: Quote }) {
  const { colors } = useByoo();
  return (
    <View style={{ gap: 9 }}>
      <Pair label="Retail equivalent" value={money(quote.retailTotal)} />
      <Pair label="Wholesale subtotal" value={money(quote.wholesaleSubtotal)} />
      <Pair label="Gross savings" value={money(quote.grossSavings)} />
      <Pair label="Flat platform fee" value={money(quote.platformFee)} />
      <View style={[styles.total, { borderColor: colors.border }]}>
        <Pair label="Total payable" value={money(quote.totalPayable)} primary />
      </View>
      <View style={[styles.savings, { backgroundColor: colors.citrus }]}>
        <T kind="label" color={colors.accentInk}>Net savings</T>
        <T kind="label" color={colors.accentInk}>{money(quote.netSavings)}</T>
      </View>
    </View>
  );
}

export function Pack({ product }: { product: Product }) {
  return <ProductPhoto product={product} style={styles.pack} />;
}

export function PoolCard({ pool }: { pool: Pool }) {
  const { colors } = useByoo();
  const percent = Math.min(100, Math.round((pool.currentQuantity / Math.max(1, pool.targetMoq)) * 100));

  return (
    <ScalePress
      accessibilityRole="button"
      accessibilityLabel={pool.product.name + ', ' + sectorLabel(pool.sector) + ', view pool'}
      onPress={() => router.push({ pathname: '/pool/[id]', params: { id: pool.id } })}
      scaleTo={0.985}
      style={[styles.pool, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <View style={[row, { alignItems: 'flex-start', gap: 14 }]}>
        <ProductPhoto product={pool.product} style={styles.cover} />
        <View style={{ flex: 1, gap: 4 }}>
          <T kind="small" color={colors.muted}>{sectorLabel(pool.sector)} · {pool.product.unit}</T>
          <T kind="subhead">{pool.product.name}</T>
          <View style={[row, { gap: 8, marginTop: 2 }]}>
            <T kind="label" color={colors.primaryDeep}>{money(pool.wholesalePrice)}</T>
            <T kind="small" color={colors.muted} style={{ textDecorationLine: 'line-through' }}>
              {money(pool.retailPrice)}
            </T>
          </View>
        </View>
        <View style={[styles.pctPill, { backgroundColor: colors.lavender }]}>
          <T kind="mono" color={colors.primaryDeep}>{percent}%</T>
        </View>
      </View>

      <ProgressBar fraction={pool.currentQuantity / Math.max(1, pool.targetMoq)} />

      <View style={[between, { flexWrap: 'wrap', gap: 4 }]}>
        <T kind="small" color={colors.muted}>
          {pool.currentQuantity}/{pool.targetMoq} units · {pool.participants} buyers
          {pool.distanceKm != null ? ` · ${pool.distanceKm.toFixed(1)} km` : ''}
        </T>
        <View style={[row, { gap: 4 }]}>
          <Clock3 color={colors.muted} size={13} />
          <T kind="small" color={colors.muted}>{remaining(pool.expiresAt)}</T>
          <ChevronRight size={15} color={colors.muted} />
        </View>
      </View>
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  account: { gap: 14, padding: 20, borderRadius: 28, borderWidth: 1 },
  guest: { ...row, alignSelf: 'center', minHeight: 44, gap: 6 },
  total: { paddingTop: 12, marginTop: 1, borderTopWidth: 1 },
  savings: { ...between, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14 },
  pack: { width: 68, height: 74, borderRadius: 14 },
  pool: { gap: 12, padding: 14, borderRadius: 12, borderBottomWidth: 1, marginBottom: 6 },
  cover: { width: 84, height: 92, borderRadius: 14, borderTopLeftRadius: 34 },
  pctPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
});
