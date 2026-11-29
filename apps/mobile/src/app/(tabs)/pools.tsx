import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import type {Order} from '@byoo/contracts';
import { Badge, Button, Card, Chip, Page, Pair, Status, T, row } from '@/components/ui';
import { AuthGate, Pack, sectorLabel } from '@/components/market';
import { useResource } from '@/lib/resource';
import { useByoo } from '@/lib/state';
import { money,readable } from '@/lib/format';
export default function MyPools(){
  const {user,colors}=useByoo();const [tab,setTab]=useState('Active');
  const orders=useResource<Order[]>(user?'/pools/mine':null,20000);
  const list=orders.data?.filter(o=>{const done=o.status==='COLLECTED'||o.status.startsWith('CANCELLED')||o.pool.status.startsWith('CANCELLED')||o.pool.status==='COMPLETED';return tab==='History'?done:!done;});
  return <Page refresh={orders.refresh}><T kind="hero">My Pools</T><T color={colors.muted}>Follow your pledges from the first unit to collection.</T>{!user?<AuthGate description="Sign in to view the pools you have joined."/>:<>
    <View style={row}>{['Active','History'].map(t=><Chip label={t} key={t} active={tab===t} onPress={()=>setTab(t)}/>)}</View>
    <Status error={orders.error} refresh={orders.refresh} loading={orders.loading&&!orders.data} empty={list?.length===0?'You have no '+tab.toLowerCase()+' orders. Explore nearby pools to join one.':undefined}/>
    {list?.map(o=><Card key={o.id}><Badge>{readable(o.status)}</Badge><View style={row}><Pack product={o.pool.product}/><View style={{flex:1}}><T kind="subhead">{o.pool.product.name}</T><T kind="small" color={colors.muted}>{sectorLabel(o.pool.sector)} · {o.quantity} unit(s)</T></View></View><Pair label="Order total" value={money(o.totalPayable)}/><Button secondary label="View order and tracker" onPress={()=>router.push({pathname:'/order/[id]',params:{id:o.id}})}/></Card>)}
    <Button label="Discover pools" arrow onPress={()=>router.navigate('/discover')}/>
  </>}</Page>;
}

