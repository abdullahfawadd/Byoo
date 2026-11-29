import React,{useEffect,useState} from 'react';
import { View } from 'react-native';
import { router,useLocalSearchParams } from 'expo-router';
import { type Dispute, type Notification, type Order } from '@byoo/contracts';
import { Badge,Button,Card,Chip,ErrorLine,Page,Pair,Status,T,row } from '@/components/ui';
import { AuthGate } from '@/components/market';
import { useByoo } from '@/lib/state';
import { api } from '@/lib/api';
import { money,readable } from '@/lib/format';
import { useAction,useResource } from '@/lib/resource';
export default function Activity(){
  const {user,colors}=useByoo(),{view}=useLocalSearchParams<{view?:string}>();const [section,setSection]=useState('Updates');
  useEffect(()=>{if(view&&['Updates','Transactions','Disputes'].includes(view))setSection(view);},[view]);
  const news=useResource<Notification[]>(user&&section==='Updates'?'/notifications':null,30000);
  const orders=useResource<Order[]>(user&&section==='Transactions'?'/escrow/transactions':null,30000);
  const disputes=useResource<Dispute[]>(user&&section==='Disputes'?'/disputes':null,30000);
  const active=section==='Updates'?news:section==='Transactions'?orders:disputes;
  const {busy,error,run}=useAction();
  async function read(n:Notification){
    if(!n.readAt){await api('/notifications/'+n.id+'/read',{});await news.refresh();}
    if(n.poolId)router.push({pathname:'/pool/[id]',params:{id:n.poolId}});
  }
  return <Page refresh={active.refresh}><T kind="hero">Activity</T><T color={colors.muted}>Your updates, simulated transactions and dispute reviews.</T>{!user?<AuthGate description="Sign in to see your private activity feed."/>:<>
    <View style={{...row,flexWrap:'wrap',gap:6}}>{['Updates','Transactions','Disputes'].map(s=><Chip key={s} active={s===section} label={s} onPress={()=>setSection(s)}/>)}</View>
    <Status error={active.error} loading={active.loading&&!active.data} refresh={active.refresh} empty={active.data?.length===0?'No '+section.toLowerCase()+' yet. New activity will appear here.':undefined}/><ErrorLine message={error}/>
    {section==='Updates'&&news.data?.map(n=><Card key={n.id}>{!n.readAt&&<Badge accent="citrus">Unread</Badge>}<T kind="subhead">{n.title}</T><T>{n.message}</T><T kind="mono" color={colors.muted}>{new Date(n.createdAt).toLocaleString()}</T>{(n.poolId||!n.readAt)&&<Button label={n.poolId?'View pool':'Mark as read'} secondary busy={busy} onPress={()=>void run(()=>read(n))}/>}</Card>)}
    {section==='Transactions'&&orders.data?.map(o=><Card key={o.id}><Badge>{readable(o.ledgerState)}</Badge><T kind="subhead">{o.pool.product.name}</T><Pair label="Total" value={money(o.totalPayable)}/><Pair label="Refunded" value={money(o.refundedAmount)}/>{o.paymentReference&&<T selectable kind="mono">{o.paymentReference}</T>}<Button secondary label="View order" onPress={()=>router.push({pathname:'/order/[id]',params:{id:o.id}})}/></Card>)}
    {section==='Disputes'&&disputes.data?.map(d=><Card key={d.id}><Badge>{readable(d.status)}</Badge><T kind="subhead">{readable(d.category)}</T><T>{d.description}</T>{d.notes&&<T kind="small">Reviewer · {d.notes}</T>}{d.resolution&&<Pair label="Resolution" value={readable(d.resolution)}/>}<Pair label="Refund" value={money(d.refundAmount)}/><T selectable kind="mono" color={colors.muted}>{d.id}</T></Card>)}
  </>}</Page>;
}

