import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowUpRight } from 'lucide-react-native';
import type { Order } from '@byoo/contracts';
import { Badge, Button, Page, Status, T, between, row } from '@/components/ui';
import { AuthGate, sectorLabel } from '@/components/market';
import { ProductPhoto } from '@/components/product-photo';
import { useResource } from '@/lib/resource';
import { useByoo } from '@/lib/state';
import { money, readable } from '@/lib/format';

function completed(order: Order) {
  return order.status === 'COLLECTED' || order.status.startsWith('CANCELLED') || order.pool.status.startsWith('CANCELLED') || order.pool.status === 'COMPLETED';
}

export default function MyPools() {
  const { user, colors } = useByoo();
  const [tab, setTab] = useState<'Active' | 'History'>('Active');
  const orders = useResource<Order[]>(user ? '/pools/mine' : null, 20000);
  const list = orders.data?.filter(order => completed(order) === (tab === 'History'));

  return <Page refresh={orders.refresh}><View style={{ gap: 5 }}>
    <T kind="hero" accessibilityRole="header">My Pools</T><T color={colors.muted}>Your pledges and collection passes.</T>
  </View>
    {!user ? <AuthGate title="Your first pledge starts here" description="Sign in to follow a pool from your first pledge through checkout and collection."/> : <>
      <View accessibilityRole="tablist" style={[styles.tabs, { borderColor: colors.border }]}>{(['Active', 'History'] as const).map(label =>
        <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: tab === label }} onPress={() => setTab(label)}
          style={({ pressed }) => [styles.tab, { opacity: pressed ? .68 : 1, borderBottomColor: tab === label ? colors.primary : 'transparent' }]}>
          <T kind="label" color={tab === label ? colors.primaryDeep : colors.muted}>{label}</T>
        </Pressable>)}</View>
      <Status error={orders.error} refresh={orders.refresh} loading={orders.loading && !orders.data}
        empty={list?.length === 0 ? tab === 'Active' ? 'You haven’t pledged to a pool yet.' : 'Collected and cancelled orders will appear here.' : undefined}/>
      {list?.map(order => <Pressable key={order.id} accessibilityRole="button" accessibilityLabel={order.pool.product.name + ', view order and tracker'}
        onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })}
        style={({ pressed }) => [styles.order, { borderColor: colors.border, opacity: pressed ? .75 : 1 }]}>
        <View style={[row, { gap: 13 }]}><ProductPhoto product={order.pool.product} style={styles.photo}/>
          <View style={{ flex: 1, gap: 5 }}><Badge>{readable(order.status)}</Badge><T kind="subhead">{order.pool.product.name}</T>
            <T kind="small" color={colors.muted}>{sectorLabel(order.pool.sector)} · {order.quantity} × {order.pool.product.unit}</T></View></View>
        <View style={between}><T kind="label">{money(order.totalPayable)}</T><View style={row}><T kind="label" color={colors.primaryDeep}>Track order</T><ArrowUpRight size={17} color={colors.primaryDeep}/></View></View>
      </Pressable>)}
      <Button label="Discover pools" arrow onPress={() => router.navigate('/discover')}/>
    </>}
  </Page>;
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderBottomWidth: 1 },
  tab: { minWidth: 92, minHeight: 47, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2 },
  order: { paddingBottom: 15, borderBottomWidth: 1, gap: 12 },
  photo: { width: 77, height: 90, borderRadius: 11 },
});
