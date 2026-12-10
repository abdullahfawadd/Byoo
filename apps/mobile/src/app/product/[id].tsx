import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { estimateOrder, isActivePledge, type Order, type Pool, type Product } from '@byoo/contracts';
import { Back, Button, Card, Page, Pair, Status, T } from '@/components/ui';
import { PoolCard } from '@/components/market';
import { ProductGallery } from '@/components/product-photo';
import { useByoo } from '@/lib/state';
import { query } from '@/lib/api';
import { money } from '@/lib/format';
import { orderProgress } from '@/lib/order-status';
import { useResource } from '@/lib/resource';

export default function ProductDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { local, user, colors, coords } = useByoo();
  const sector = local.sector || user?.sector || 'G-9';
  const product = useResource<Product>('/catalog/products/' + encodeURIComponent(id));
  const pools = useResource<Pool[]>(product.data ? query('/pools/nearby', { sector, ...coords, q: product.data.name, radiusKm: 2.5 }) : null);
  const orders = useResource<Order[]>(user ? '/pools/mine' : null, 0, user?.id);
  const p = product.data;
  const participation=orders.data?.find(order=>order.pool.product.id===p?.id&&isActivePledge(order)&&order.status!=='COLLECTED'&&!order.pool.status.startsWith('CANCELLED'));
  const matches = pools.data?.filter(pool => pool.product.id === p?.id);
  return <Page refresh={() => { void product.refresh(); void pools.refresh(); void orders.refresh(); }}><Back label="Discover"/>
    <Status loading={product.loading && !p} error={product.error} refresh={product.refresh}/>
    {p && <>
      <ProductGallery key={p.id} product={p}/>
      <View style={{ gap: 5 }}><T kind="small" color={colors.muted}>{p.category.name}</T>
        <T kind="hero" accessibilityRole="header">{p.name}</T><T color={colors.muted}>{p.unit}</T></View>
      <Card><Pair primary label="Wholesale price" value={money(p.wholesalePrice)}/><Pair label="Retail price" value={money(p.retailPrice)}/>
        <Pair label="Savings on one unit after the fee" value={money(estimateOrder(1, p.retailPrice, p.wholesalePrice).netSavings)}/>
        <Pair label="Pool target" value={p.targetMoq + ' units'}/></Card>
      {p.description ? <T color={colors.muted}>{p.description}</T> : null}
      {participation&&<Card>
        <T kind="subhead">Your existing pledge</T>
        <T color={colors.muted}>{participation.quantity} × {p.unit} · {participation.pool.sector}</T>
        <Pair label="Order status" value={orderProgress(participation).label}/>
        <Button label={orderProgress(participation).action} onPress={()=>router.push({pathname:'/order/[id]',params:{id:participation.id}})}/>
      </Card>}
      <T kind="subhead">Pools near {sector}</T><Status loading={pools.loading && !pools.data} error={pools.error} refresh={pools.refresh}
        empty={matches?.length === 0 ? 'No open pool for this product within 2.5 km.' : undefined}/>
      {matches?.map(pool => <PoolCard key={pool.id} pool={pool}/>)}
      <Button label="Start a pool for this product" arrow onPress={() => router.push({ pathname: '/create', params: { productId: p.id } })}/>
    </>}
  </Page>;
}
