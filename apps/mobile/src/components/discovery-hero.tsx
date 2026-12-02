import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowUpRight, Clock3 } from 'lucide-react-native';
import type { Pool, Product } from '@byoo/contracts';
import { money, remaining } from '@/lib/format';
import { useByoo } from '@/lib/state';
import { ProductPhoto } from './product-photo';
import { T, between, row } from './ui';

type Feature = { product: Product; pool?: Pool; open: () => void };

export function DiscoveryHero({ product, pool, open }: Feature) {
  const { colors } = useByoo();
  const wholesale = pool?.wholesalePrice ?? product.wholesalePrice;
  return <Pressable accessibilityRole="button" onPress={open}
    accessibilityLabel={pool ? `Open ${product.name} pool, ${money(wholesale)} per ${product.unit}` : `View ${product.name} in the catalog`}
    style={({ pressed }) => [styles.surface, { opacity: pressed ? .9 : 1 }]}>
    <View style={styles.cover}>
      <ProductPhoto product={product} landscape style={StyleSheet.absoluteFill}/>
      <View style={styles.caption}><View style={[styles.light, { backgroundColor: pool ? '#D9F36A' : '#FFFFFF' }]}/><T kind="mono" color="#FFFFFF" style={styles.captionType}>{pool ? `POOL IN ${pool.sector}` : 'FROM THE CATALOG'}</T></View>
    </View>
    <View style={[styles.info, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[between, { alignItems: 'flex-start', gap: 14 }]}><View style={{ flex: 1, gap: 5 }}>
        <T kind="title" style={styles.title}>{product.name}</T>
        <T kind="small" color={colors.muted}>{product.unit} · {product.category.name}</T>
      </View><View style={[styles.open, { backgroundColor: colors.primary }]}><ArrowUpRight color={colors.onPrimary} size={20}/></View></View>
      <View style={[styles.priceRow, { borderColor: colors.border }]}>
        <View style={[row, { gap: 8, flexWrap: 'wrap' }]}><T kind="subhead">{money(wholesale)}</T><T kind="small" color={colors.muted} style={{ textDecorationLine: 'line-through' }}>{money(pool?.retailPrice ?? product.retailPrice)}</T></View>
        {pool ? <View style={[row, { gap: 4 }]}><Clock3 size={14} color={colors.muted}/><T kind="small" color={colors.muted}>{remaining(pool.expiresAt)}</T></View>
          : <T kind="small" color={colors.muted}>Wholesale</T>}
      </View>
      {pool && <T kind="small" color={colors.muted}>{pool.currentQuantity} of {pool.targetMoq} units pledged</T>}
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  surface: { borderRadius: 17, overflow: 'hidden' },
  cover: { width: '100%', aspectRatio: 1.95, backgroundColor: '#B86B4F', justifyContent: 'flex-end', alignItems: 'flex-start', padding: 12 },
  caption: { ...row, backgroundColor: '#211A2BE6', borderRadius: 6, paddingVertical: 5, paddingHorizontal: 8, gap: 6 },
  captionType: { fontSize: 10, lineHeight: 15, letterSpacing: .7 },
  light: { width: 6, height: 6, borderRadius: 3 },
  info: { gap: 8, paddingHorizontal: 16, paddingVertical: 14, borderWidth: StyleSheet.hairlineWidth, borderTopWidth: 0, borderBottomLeftRadius: 17, borderBottomRightRadius: 17 },
  title: { fontSize: 24, lineHeight: 29, letterSpacing: -1.15 },
  open: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  priceRow: { ...between, flexWrap: 'wrap', gap: 4, paddingTop: 9, borderTopWidth: StyleSheet.hairlineWidth },
});
