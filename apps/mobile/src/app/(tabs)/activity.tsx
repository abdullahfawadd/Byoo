import { useState } from 'react';
import { View } from 'react-native';
import { router,useLocalSearchParams } from 'expo-router';
import type { Dispute, Notification, Order } from '@byoo/contracts';
import { Badge,Button,Card,Chip,ErrorLine,Page,Pair,Status,T,row } from '@/components/ui';
import { AuthGate } from '@/components/market';
import { useByoo } from '@/lib/state';
import { api } from '@/lib/api';
import { money,readable } from '@/lib/format';
import { activeOrderForPool, paymentLabels } from '@/lib/order-status';
import { useAction,useResource } from '@/lib/resource';
export default function Activity(){
  const {user,colors}=useByoo(),{view}=useLocalSearchParams<{view?:string}>();
  const sections=['Updates','Transactions','Disputes'] as const;
  const section=sections.find(value=>value===view)??'Updates';
  const news=useResource<Notification[]>(user&&section==='Updates'?'/notifications':null,30000,user?.id);
  const orders=useResource<Order[]>(user&&section==='Transactions'?'/escrow/transactions':null,30000,user?.id);
  const disputes=useResource<Dispute[]>(user&&section==='Disputes'?'/disputes':null,30000,user?.id);
  const active=section==='Updates'?news:section==='Transactions'?orders:disputes;
  const {busy,error,run}=useAction();
  const [pending,setPending]=useState<string>();
  async function read(n:Notification){
    setPending(n.id);
    try {
      if(!n.readAt){await api('/notifications/'+n.id+'/read',{});void news.refresh();}
      if (!n.poolId) return;
      if (['POOL_MILESTONE','THRESHOLD_MET','DELIVERED_AT_HUB'].includes(n.type)) {
        const privateOrders=await api<Order[]>('/pools/mine');
        const order=activeOrderForPool(privateOrders,n.poolId);
        if (order) {
          router.push({pathname:'/order/[id]',params:{id:order.id}});
          return;
        }
      }
      router.push({pathname:'/pool/[id]',params:{id:n.poolId}});
    } finally {
      setPending(undefined);
    }
  }
  return <Page refresh={active.refresh}><T kind="hero">Activity</T><T color={colors.muted}>Your updates, payment history and dispute reviews.</T>{!user?<AuthGate description="Sign in to see your private activity feed."/>:<>
    <View style={{...row,flexWrap:'wrap',gap:6}}>{sections.map(s=><Chip key={s} active={s===section} label={s} onPress={()=>router.setParams({view:s})}/>)}</View>
    <Status error={active.error} loading={active.loading&&!active.data} refresh={active.refresh} empty={active.data?.length===0?'No '+section.toLowerCase()+' yet. New activity will appear here.':undefined}/><ErrorLine message={error}/>
    {section==='Updates'&&news.data?.map(n=><Card key={n.id}>{!n.readAt&&<Badge accent="citrus">Unread</Badge>}<T kind="subhead">{n.title}</T><T>{n.message}</T><T kind="small" color={colors.muted}>{new Date(n.createdAt).toLocaleString()}</T>{(n.poolId||!n.readAt)&&<Button label={n.poolId?'View update':'Mark as read'} secondary busy={pending===n.id} disabled={busy&&pending!==n.id} onPress={()=>void run(()=>read(n))}/>}</Card>)}
    {section==='Transactions'&&orders.data?.map(o=><Card key={o.id}><Badge>{o.payment?'Stripe test · '+o.payment.state.replaceAll('_',' '):o.method?'Historical demo':paymentLabels[o.ledgerState]}</Badge><T kind="subhead">{o.pool.product.name}</T><Pair label="Total" value={money(o.totalPayable)}/>{o.refundedAmount>0&&<Pair label="Refunded" value={money(o.refundedAmount)}/>}
      {o.payment?.paidAt&&<Pair label="Payment date" value={new Date(o.payment.paidAt).toLocaleDateString()}/>}
      <Pair label="Wholesale" value={money(o.wholesaleSubtotal)}/><Pair label="Byoo fee" value={money(o.platformFee)}/>
      {o.paymentReference&&<T selectable kind="mono">{o.paymentReference}</T>}<Button secondary label="View order" onPress={()=>router.push({pathname:'/order/[id]',params:{id:o.id}})}/></Card>)}
    {section==='Disputes'&&disputes.data?.map(d=><Card key={d.id}><Badge>{readable(d.status)}</Badge><T kind="subhead">{readable(d.category)}</T><T>{d.description}</T>{d.notes&&<T kind="small">Reviewer · {d.notes}</T>}{d.resolution&&<Pair label="Resolution" value={readable(d.resolution)}/>}<Pair label="Refund" value={money(d.refundAmount)}/><T selectable kind="mono" color={colors.muted}>{d.id}</T></Card>)}
  </>}</Page>;
}
