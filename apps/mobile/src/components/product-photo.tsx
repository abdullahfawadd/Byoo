import { type ComponentRef, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ChevronLeft, ChevronRight, PackageOpen } from 'lucide-react-native';
import type { Product } from '@byoo/contracts';
import { useByoo } from '@/lib/state';
import { T, between, row } from './ui';

const editions: Record<string, number[]> = {
  'RICE-5KG': [require('../../assets/pantry/rice-5kg-1.webp'), require('../../assets/pantry/rice-5kg-2.webp'), require('../../assets/pantry/rice-5kg-3.webp')],
  'ATTA-10KG': [require('../../assets/pantry/atta-10kg-1.webp'), require('../../assets/pantry/atta-10kg-2.webp'), require('../../assets/pantry/atta-10kg-3.webp')],
  'OIL-5L': [require('../../assets/pantry/oil-5l-1.webp'), require('../../assets/pantry/oil-5l-2.webp'), require('../../assets/pantry/oil-5l-3.webp')],
  'TEA-900G': [require('../../assets/pantry/tea-900g-1.webp'), require('../../assets/pantry/tea-900g-2.webp'), require('../../assets/pantry/tea-900g-3.webp')],
  'GHEE-5KG': [require('../../assets/pantry/ghee-5kg-1.webp'), require('../../assets/pantry/ghee-5kg-2.webp'), require('../../assets/pantry/ghee-5kg-3.webp')],
  'DAAL-5KG': [require('../../assets/pantry/daal-5kg-1.webp'), require('../../assets/pantry/daal-5kg-2.webp'), require('../../assets/pantry/daal-5kg-3.webp')],
};

const viewNames = ['Front view', 'Packaging and ingredients', 'Close-up'];

type Subject = Pick<Product, 'sku'>;
export function ProductPhoto({ product, landscape = false, style }: { product: Subject; landscape?: boolean; style?: StyleProp<ViewStyle> }) {
  const { colors } = useByoo();
  const source = editions[product.sku]?.[landscape ? 1 : 0];
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.frame, { backgroundColor: colors.elevated }, style]}>
    {source ? <Image source={source} resizeMode="contain" style={styles.photo}/> : <PackageOpen size={32} color={colors.muted}/>}
  </View>;
}

export function ProductGallery({ product }: { product: Subject & { name: string } }) {
  const { colors, reduced } = useByoo();
  const photos = editions[product.sku];
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  if (!photos) return <ProductPhoto product={product} style={{ height: 160 }}/>;
  function move(next: number) {
    if (next < 0 || next >= photos.length) return;
    setIndex(next);
    scroll.current?.scrollTo({ x: width * next, animated: !reduced });
  }
  return <View style={{ gap: 7 }} onLayout={event => {
    const w = Math.round(event.nativeEvent.layout.width);
    if (w !== width) {setWidth(w); scroll.current?.scrollTo({x: index * w, animated: false});}
  }}>
    <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} directionalLockEnabled
      onMomentumScrollEnd={event => { if (width) setIndex(Math.max(0, Math.min(photos.length-1, Math.round(event.nativeEvent.contentOffset.x / width)))); }}
      style={{ backgroundColor: colors.elevated, borderRadius: 7 }}>
      {width > 0 && photos.map((source, i) => <Image key={source} source={source} resizeMode="contain" accessible accessibilityLabel={product.name + ', ' + viewNames[i]} style={{ width, height: Math.min(380, width * .9) }}/>)}
    </ScrollView>
    <View style={[between, { gap: 8 }]}><View style={[row, { gap: 6, flex: 1, flexWrap: 'wrap' }]}>{photos.map((_,i) => <View key={i} style={{ width: i===index?22:7, height:3, borderRadius:2, backgroundColor:i===index?colors.text:colors.border }}/>)}
      <T kind="small" color={colors.muted} accessibilityLiveRegion="polite" style={{ marginLeft:5 }}>{viewNames[index]}</T></View>
      <View style={row}>{[-1,1].map(n => {const disabled=index+n<0||index+n>=photos.length;const Icon=n<0?ChevronLeft:ChevronRight;
        return <Pressable key={n} disabled={disabled} accessibilityRole="button" accessibilityState={{disabled}} accessibilityLabel={n<0?'Previous product image':'Next product image'}
          onPress={()=>move(index+n)} style={[styles.control,{borderColor:colors.border,opacity:disabled ? .35 : 1}]}><Icon size={17} color={colors.text}/></Pressable>;})}</View>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  frame: { alignItems:'center',justifyContent:'center',overflow:'hidden' },
  photo: { width: '100%', height: '100%' },
  control: {width:44,height:44,borderRadius:22,borderWidth:StyleSheet.hairlineWidth,alignItems:'center',justifyContent:'center'},
});
