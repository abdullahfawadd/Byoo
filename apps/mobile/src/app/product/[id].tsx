import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { estimateOrder, type Pool, type Product } from '@byoo/contracts';
import { Back, Button, Card, Page, Pair, Status, T } from '@/components/ui';
import { PoolCard } from '@/components/market';
import { ProductPhoto } from '@/components/product-photo';
import { useByoo } from '@/lib/state';
import { query } from '@/lib/api';
import { money } from '@/lib/format';
import { useResource } from '@/lib/resource';

export default function ProductDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { local, user, colors, coords } = useByoo();
  const sector = local.sector || user?.sector || 'G-9';
  const product = useResource<Product>('/catalog/products/' + encodeURIComponent(id));
  const pools = useResource<Pool[]>(product.data ? query('/pools/nearby', { sector, ...coords, q: product.data.name, radiusKm: 2.5 }) : null);
  const p = product.data;
  const matches = pools.data?.filter(pool => pool.product.id === id);
  return <Page refresh={() => { void product.refresh(); void pools.refresh(); }}><Back label="Discover"/>
    <Status loading={product.loading && !p} error={product.error} refresh={product.refresh}/>
    {p && <>
      <ProductPhoto product={p} landscape style={{ width: '100%', aspectRatio: 1.54, borderRadius: 17 }}/>
      <View style={{ gap: 5 }}><T kind="mono" color={colors.primaryDeep}>{p.category.name.toUpperCase()}</T>
        <T kind="hero" accessibilityRole="header">{p.name}</T><T color={colors.muted}>{p.unit}</T></View>
      <Card><Pair primary label="Wholesale price" value={money(p.wholesalePrice)}/><Pair label="Retail price" value={money(p.retailPrice)}/>
        <Pair label="Savings on one unit after the fee" value={money(estimateOrder(1, p.retailPrice, p.wholesalePrice).netSavings)}/>
        <Pair label="Pool target" value={p.targetMoq + ' units'}/></Card>
      {p.description ? <T color={colors.muted}>{p.description}</T> : null}
      <T kind="subhead">Pools near {sector}</T><Status loading={pools.loading && !pools.data} error={pools.error} refresh={pools.refresh}
        empty={matches?.length === 0 ? 'No open pool for this product within 2.5 km.' : undefined}/>
      {matches?.map(pool => <PoolCard key={pool.id} pool={pool}/>)}
      <Button label="Start a pool for this product" arrow onPress={() => router.push({ pathname: '/create', params: { productId: p.id } })}/>
    </>}
  </Page>;
}
