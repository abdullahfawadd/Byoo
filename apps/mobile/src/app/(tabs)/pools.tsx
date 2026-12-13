import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowUpRight } from 'lucide-react-native';
import { isActivePledge, type Order } from '@byoo/contracts';
import { Badge, Button, Page, Status, T, between, row } from '@/components/ui';
import { AuthGate, sectorLabel } from '@/components/market';
import { ScalePress, ProgressBar } from '@/components/motion';
import { ProductPhoto } from '@/components/product-photo';
import { useResource, useScreenClock } from '@/lib/resource';
import { useByoo } from '@/lib/state';
import { money } from '@/lib/format';
import { orderProgress } from '@/lib/order-status';

function completed(order: Order) {
  return order.status === 'COLLECTED' || !isActivePledge(order) || order.pool.status.startsWith('CANCELLED') || order.pool.status === 'COMPLETED';
}

export default function MyPools() {
  const { user, colors } = useByoo();
  const [tab, setTab] = useState<'Active' | 'History'>('Active');
  const orders = useResource<Order[]>(user ? '/pools/mine' : null, 20000, user?.id);
  const now = useScreenClock(tab==='Active' && user ? 10000 : 0);
  const list = orders.data?.filter(order => completed(order) === (tab === 'History')).map(order=>({order, progress:orderProgress(order,now)}));
  if (tab === 'Active') list?.sort((a,b)=>a.progress.priority-b.progress.priority);

  const active=orders.data?.filter(order=>!completed(order));
  const ready=active?.filter(order=>order.status==='READY_FOR_PICKUP');
  const due=active?.filter(order=>orderProgress(order,now).priority===1);
  return <Page refresh={orders.refresh} refreshing={orders.loading && Boolean(orders.data)}><View style={{ gap: 5 }}>
    <T kind="hero" accessibilityRole="header">My Pools</T>
    {!!active?.length&&<T color={colors.muted}>{active.length} active · {ready?.length} ready to collect · {due?.length} awaiting checkout</T>}
  </View>
    {!user ? <AuthGate title="Your first pledge starts here" description="Sign in to follow a pool from your first pledge through checkout and collection."/> : <>
      <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: colors.elevated, borderColor: colors.border }]}>{(['Active', 'History'] as const).map(label =>
        <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: tab === label }} onPress={() => setTab(label)}
          style={({ pressed }) => [styles.tab, { opacity: pressed ? .72 : 1, backgroundColor: tab === label ? colors.surface : 'transparent' }]}>
          <T kind="label" color={tab === label ? colors.primaryDeep : colors.muted}>{label}</T>
        </Pressable>)}</View>
      <Status error={orders.error} refresh={orders.refresh} loading={orders.loading && !orders.data}
        empty={list?.length === 0 ? tab === 'Active' ? 'You haven’t pledged to a pool yet.' : 'Collected and cancelled orders will appear here.' : undefined}/>
      {list?.map(({order,progress}) => <ScalePress key={order.id} accessibilityRole="button" accessibilityLabel={`${order.pool.product.name}, ${progress.label}, ${progress.action}`}
        onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })}
        scaleTo={0.985}
        style={[styles.order, { backgroundColor: progress.priority===0?colors.lavender:colors.background, borderColor: colors.border }]}>
        <View style={[row, { gap: 13 }]}><ProductPhoto product={order.pool.product} style={styles.photo}/>
          <View style={{ flex: 1, gap: 5 }}><Badge accent={progress.priority<2?'citrus':'lavender'}>{progress.label}</Badge><T kind="subhead">{order.pool.product.name}</T>
            <T kind="small" color={colors.muted}>{sectorLabel(order.pool.sector)} · {order.quantity} × {order.pool.product.unit}</T>
            {progress.priority===0&&<T kind="small" color={colors.muted}>{order.pool.hub.name}</T>}
            {progress.priority===2&&order.pool.status==='FORMING'&&<T kind="small" color={colors.muted}>{order.pool.currentQuantity} of {order.pool.targetMoq} units pledged</T>}
          </View></View>
        {order.pool.status==='FORMING'&&<ProgressBar fraction={order.pool.currentQuantity/Math.max(1,order.pool.targetMoq)}/>}
        {order.payment&&<T kind="small" color={colors.muted}>Stripe sandbox · {order.payment.state.replaceAll('_',' ')}</T>}
        <View style={[between, styles.orderFoot, { borderColor: colors.border }]}><T kind="label">{money(order.totalPayable)}</T><View style={[row, styles.action]}><T kind="label" color={colors.primaryDeep} style={{flexShrink:1}}>{progress.action}</T><ArrowUpRight size={17} color={colors.primaryDeep}/></View></View>
      </ScalePress>)}
      <Button label="Discover pools" arrow onPress={() => router.navigate('/discover')}/>
    </>}
  </Page>;
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 999, borderWidth: 1, gap: 4 },
  tab: { flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  order: { paddingVertical: 17, paddingHorizontal: 10, borderBottomWidth: 1, gap: 14 },
  orderFoot: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, flexWrap: 'wrap' },
  action: { flexShrink: 1 },
  photo: { width: 86, height: 96, borderRadius: 14, borderTopLeftRadius: 36 },
});
