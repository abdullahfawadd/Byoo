import { StyleSheet, View } from 'react-native';
import { ArrowUpRight, Clock3 } from 'lucide-react-native';
import { estimateOrder, type Pool, type Product } from '@byoo/contracts';
import { money, remaining } from '@/lib/format';
import { useByoo } from '@/lib/state';
import { ProgressBar, ScalePress } from './motion';
import { ProductPhoto } from './product-photo';
import { T, between, row } from './ui';

type Feature = { product: Product; pool?: Pool; open: () => void };

export function DiscoveryHero({ product, pool, open }: Feature) {
  const { colors } = useByoo();
  const wholesale = pool?.wholesalePrice ?? product.wholesalePrice;
  const retail = pool?.retailPrice ?? product.retailPrice;
  const quote = estimateOrder(1, retail, wholesale);

  return (
    <ScalePress
      accessibilityRole="button"
      onPress={open}
      scaleTo={0.985}
      accessibilityLabel={pool ? `Open ${product.name} pool, ${money(wholesale)} per ${product.unit}` : `View ${product.name} in the catalog`}
      style={[styles.surface, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <View style={[styles.cover, { backgroundColor: colors.elevated }]}>
        <ProductPhoto product={product} landscape style={StyleSheet.absoluteFill} />
        <View style={styles.coverOverlay}>
          <View style={styles.caption}>
            <View style={[styles.light, { backgroundColor: pool ? colors.coral : '#ffffff' }]} />
            <T kind="mono" color="#ffffff" style={styles.captionType}>
              {pool ? `POOL IN ${pool.sector}` : 'FROM THE CATALOG'}
            </T>
          </View>
          {quote.netSavings > 0 && (
            <View style={[styles.savingPill, { backgroundColor: colors.citrus }]}>
              <T kind="label" color={colors.accentInk} style={{ fontSize: 12 }}>
                Save {money(quote.netSavings)}
              </T>
            </View>
          )}
        </View>
      </View>

      <View style={styles.info}>
        <View style={[between, { alignItems: 'flex-start', gap: 14 }]}>
          <View style={{ flex: 1, gap: 4 }}>
            <T kind="title" style={styles.title}>{product.name}</T>
            <T kind="small" color={colors.muted}>{product.unit} · {product.category.name}</T>
          </View>
          <View style={[styles.open, { backgroundColor: colors.primary }]}>
            <ArrowUpRight color={colors.onPrimary} size={20} />
          </View>
        </View>

        <View style={[styles.priceRow, { borderColor: colors.border }]}>
          <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
            <T kind="subhead" color={colors.primaryDeep}>{money(wholesale)}</T>
            <T kind="small" color={colors.muted} style={{ textDecorationLine: 'line-through' }}>
              {money(retail)}
            </T>
          </View>
          {pool ? (
            <View style={[row, { gap: 4 }]}>
              <Clock3 size={14} color={colors.muted} />
              <T kind="small" color={colors.muted}>{remaining(pool.expiresAt)}</T>
            </View>
          ) : (
            <T kind="small" color={colors.muted}>Wholesale</T>
          )}
        </View>

        {pool && (
          <View style={{ gap: 6 }}>
            <ProgressBar fraction={pool.currentQuantity / Math.max(1, pool.targetMoq)} />
            <T kind="small" color={colors.muted}>
              {pool.currentQuantity} of {pool.targetMoq} units pledged · {pool.participants} neighbours
            </T>
          </View>
        )}
      </View>
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  surface: { borderRadius: 28, overflow: 'hidden', borderWidth: 1 },
  cover: { width: '100%', aspectRatio: 1.56, justifyContent: 'flex-end', padding: 14 },
  coverOverlay: { ...between, flexWrap: 'wrap', gap: 8 },
  caption: { ...row, backgroundColor: 'rgba(24, 23, 21, 0.82)', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11, gap: 6 },
  captionType: { fontSize: 10, lineHeight: 14, letterSpacing: 0.7 },
  savingPill: { borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11 },
  light: { width: 6, height: 6, borderRadius: 3 },
  info: { gap: 11, paddingHorizontal: 18, paddingVertical: 16 },
  title: { fontSize: 23, lineHeight: 28, letterSpacing: -1 },
  open: { width: 44, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  priceRow: { ...between, flexWrap: 'wrap', gap: 4, paddingTop: 11, borderTopWidth: StyleSheet.hairlineWidth },
});
