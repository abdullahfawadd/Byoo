import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { router,useLocalSearchParams } from 'expo-router';
import { estimateOrder, type Order, type Pool, type Tracker } from '@byoo/contracts';
import { Badge, Back, Button, Card, Counter, ErrorLine, Page, Pair, Status, T, between } from '@/components/ui';
import { Dots } from '@/components/art';
import { AuthGate, QuoteRows, sectorLabel } from '@/components/market';
import { ProductPhoto } from '@/components/product-photo';
import { useByoo } from '@/lib/state';
import { api,requestKey } from '@/lib/api';
import { useAction,useResource } from '@/lib/resource';
import { gridCount,money,readable,remaining } from '@/lib/format';
import { useLivePool } from '@/lib/live';
import { Reveal } from '@/components/motion';
export default function PoolDetails(){
  const {id}=useLocalSearchParams<{id:string}>();const {user,colors,coords}=useByoo();
  const resource=useResource<Pool>('/pools/'+encodeURIComponent(id),15000), p=resource.data;
  const tracker=useResource<Tracker>(p?'/pools/'+encodeURIComponent(id)+'/tracker':null,30000);
  useLivePool(id,()=>{void resource.refresh();void tracker.refresh();});
  const [qty,setQty]=useState(1), [review,setReview]=useState(false);
  const {busy,error,run}=useAction();const key=useRef({payload:'',id:''});
  const left=p?Math.max(0,p.targetMoq-p.currentQuantity):0;
  async function join(){
    if(!p)return;
    if(qty>left)throw new Error('The pool has fewer units available. Adjust your quantity.');
    const signature=[id,qty,coords?.lat,coords?.lng].join('|');
    if(key.current.payload!==signature)key.current={payload:signature,id:requestKey()};
    const order=await api<Order>('/pools/join',{poolId:id,quantity:qty,...coords},key.current.id);
    router.replace({pathname:'/order/[id]',params:{id:order.id,joined:'1'}});
  }
  return <Page refresh={resource.refresh}><Back label="Discover"/><Status loading={resource.loading&&!p} error={resource.error} refresh={resource.refresh}/>
    {p&&<><View style={{ gap: 13 }}><View style={{ position: 'relative' }}>
      <ProductPhoto product={p.product} landscape style={{ width: '100%', aspectRatio: 1.65, borderRadius: 17 }}/>
      <View style={{ position: 'absolute', bottom: 11, left: 12 }}><Badge accent="citrus">{readable(p.status)}</Badge></View></View>
      <T kind="mono" color={colors.primaryDeep}>{sectorLabel(p.sector).toUpperCase()} · {p.product.unit.toUpperCase()}</T>
      <T kind="hero" accessibilityRole="header">{p.product.name}</T>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 9 }}><T kind="title">{money(p.wholesalePrice)}</T>
        <T color={colors.muted} style={{ textDecorationLine: 'line-through' }}>{money(p.retailPrice)}</T></View>
      {p.product.description ? <T color={colors.muted}>{p.product.description}</T> : null}
    </View>
      <Card><View style={between}><T kind="subhead">Pool progress</T><T kind="mono">{remaining(p.expiresAt)}</T></View><Dots count={gridCount(p.currentQuantity,p.targetMoq)} projected={user && p.status==='FORMING' ? gridCount(p.currentQuantity+qty,p.targetMoq)-gridCount(p.currentQuantity,p.targetMoq) : 0}/>{p.status==='THRESHOLD_MET'&&<Reveal identity={p.status}><Badge accent="citrus">Target reached · checkout open</Badge></Reveal>}<Pair label="Units pledged" value={p.currentQuantity+' / '+p.targetMoq}/><Pair label="Participants" value={String(p.participants)}/><Pair label="Discovery radius" value={p.radiusKm+' km'}/></Card>
      <T kind="small" color={colors.muted}>{left} units remain to reach the {p.targetMoq}-unit target.</T>
      <Card><T kind="subhead">Collection hub</T><T kind="label">{p.hub.name}</T><T color={colors.muted}>{p.hub.address}</T><T kind="small">{p.hub.instructions}</T></Card>
      {p.status==='FORMING' && left>0 ? user?<Card><T kind="subhead">{review?'Review your pledge':'Your pledge'}</T><Counter value={qty} max={left} onChange={v=>{setReview(false);setQty(v);}}/><QuoteRows quote={estimateOrder(qty,p.retailPrice,p.wholesalePrice)}/>
        {review&&<T kind="small" color={colors.muted}>Confirm your quantity. You can complete simulated checkout from your order.</T>}<ErrorLine message={error}/>
        <Button label={review?'Confirm pledge':'Review and join'} busy={busy} onPress={()=>review?void run(join):setReview(true)}/></Card>:<AuthGate description="Sign in to pledge units and track your order." returnTo={'/pool/'+id}/>:<Card><T kind="label">Pledging is closed</T><T color={colors.muted}>You can still follow the pool timeline.</T></Card>}
      <Card><T kind="subhead">Pool timeline</T><Status error={tracker.error} loading={tracker.loading&&!tracker.data} refresh={tracker.refresh} empty={tracker.data?.events.length===0?'The first milestone will appear here.':undefined}/>{tracker.data?.events.map(e=><View key={e.id}><T kind="label">{readable(e.type)}</T><T kind="mono" color={colors.muted}>{new Date(e.timestamp).toLocaleString()}</T></View>)}</Card>
    </>}
  </Page>;
}
