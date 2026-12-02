import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { PackageOpen } from 'lucide-react-native';
import type { Product } from '@byoo/contracts';
import { useByoo } from '@/lib/state';

export const marketPhoto = require('../../assets/basmati-market.webp');

const photos: Record<string, number> = {
  RICE: require('../../assets/rice.webp'),
  ATTA: require('../../assets/atta.webp'),
  OIL: require('../../assets/oil.webp'),
  TEA: require('../../assets/tea.webp'),
  GHEE: require('../../assets/ghee.webp'),
  DAAL: require('../../assets/daal.webp'),
};

export function ProductPhoto({ product, landscape = false, style }: {
  product: Pick<Product, 'sku'>;
  landscape?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useByoo();
  const family = product.sku.toUpperCase().split('-')[0];
  const source = landscape && family === 'RICE' ? marketPhoto : photos[family];
  return <View accessible={false} importantForAccessibility="no-hide-descendants"
    style={[styles.frame, { backgroundColor: colors.elevated }, style]}>
    {source ? <Image source={source} resizeMode="cover" style={styles.image}/>
      : <PackageOpen size={34} strokeWidth={1.4} color={colors.muted}/>}
  </View>;
}

const styles = StyleSheet.create({
  frame: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
});
