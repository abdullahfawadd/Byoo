import { ReviewSheet, Timeline } from '@/components/order-ledger';
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { router,useLocalSearchParams } from 'expo-router';
import { estimateOrder, type Order, type Pool, type Tracker } from '@byoo/contracts';
import { Badge, Back, Button, Card, Counter, ErrorLine, Page, Pair, Status, T } from '@/components/ui';
import { PoolLedger } from '@/components/pool-ledger';
import { AuthGate, QuoteRows, sectorLabel } from '@/components/market';
import { ProductGallery } from '@/components/product-photo';
import { useByoo } from '@/lib/state';
import { ApiError,api,requestKey } from '@/lib/api';
import { useAction,useResource,useScreenClock } from '@/lib/resource';
import { money } from '@/lib/format';
import { activeOrderForPool, canCheckout, orderProgress, poolLabel } from '@/lib/order-status';
import { useLivePool } from '@/lib/live';
import { Reveal } from '@/components/motion';
export default function PoolDetails(){
  const {id}=useLocalSearchParams<{id:string}>();const {user,colors,coords}=useByoo();
  const resource=useResource<Pool>('/pools/'+encodeURIComponent(id),15000), p=resource.data;
  const participation=useResource<Order[]>(user?'/pools/mine':null,15000,user?.id);
  const tracker=useResource<Tracker>(p?'/pools/'+encodeURIComponent(id)+'/tracker':null,30000);
  useLivePool(id,()=>{void resource.refresh();void tracker.refresh();void participation.refresh();});
  const [qty,setQty]=useState(1), [review,setReview]=useState(false);
  const {busy,error,run,setError}=useAction();
  const key=useRef({payload:'',id:''});
  const now=useScreenClock(p?.status==='FORMING'||p?.status==='THRESHOLD_MET'?10000:0);
  const left=p?Math.max(0,p.targetMoq-p.currentQuantity):0;
  const existing=activeOrderForPool(participation.data,id);
  const joinable=Boolean(p?.status==='FORMING' && Date.parse(p.expiresAt)>now && left>0);
  const canPledge=joinable && user?.role==='CONSUMER' && Boolean(participation.data) && !participation.error && !existing;
  function openOrder(order:Order) {
    router.push({pathname:'/order/[id]',params:{id:order.id}});
  }
  function refreshAll() {
    void resource.refresh();
    void participation.refresh();
    void tracker.refresh();
  }
  async function join(){
    if(!canPledge || !p)return;
    if(qty>left)throw new Error('The pool has fewer units available. Adjust your quantity.');
    const signature=[user?.id,id,qty,coords?.lat,coords?.lng].join('|');
    if(key.current.payload!==signature)key.current={payload:signature,id:requestKey()};
    try {
      const order=await api<Order>('/pools/join',{poolId:id,quantity:qty,...coords},key.current.id);
      setReview(false);
      router.replace({pathname:'/order/[id]',params:{id:order.id,joined:'1'}});
    } catch (problem) {
      if (!(problem instanceof ApiError)) throw problem;
      if (problem.code==='INSUFFICIENT_CAPACITY') {
        const latest=await resource.refresh();
        const available=latest && Math.max(0,latest.targetMoq-latest.currentQuantity);
        throw new Error(available ? `Only ${available} ${available===1?'unit is':'units are'} available. Adjust your pledge and try again.` : 'The available quantity changed. Refresh this pool before pledging.');
      }
      if (problem.code!=='DUPLICATE_JOIN' && problem.code!=='POOL_CLOSED') throw problem;
      const [latest]=await Promise.all([participation.refresh(),resource.refresh()]);
      const previous=activeOrderForPool(latest,id);
      if (previous) {
        setReview(false);
        return;
      }
      if (!latest || problem.code==='DUPLICATE_JOIN') {
        throw new Error('We couldn’t confirm your existing pledge. Check My Pools or refresh this pool before trying again.');
      }
      throw new Error('This pool has closed for new pledges. You can still follow its progress.');
    }
  }
  return <Page refresh={refreshAll}><Back label="Discover"/><Status loading={resource.loading&&!p} error={resource.error} refresh={resource.refresh}/>
    {p&&<><View style={{ gap: 13 }}><ProductGallery key={p.product.id} product={p.product}/>
      <Badge>{poolLabel(p.status)}</Badge>
      <T kind="small" color={colors.muted}>{sectorLabel(p.sector)} · {p.product.unit}</T>
      <T kind="hero" accessibilityRole="header">{p.product.name}</T>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 9 }}><T kind="title">{money(p.wholesalePrice)}</T>
        <T color={colors.muted} style={{ textDecorationLine: 'line-through' }}>{money(p.retailPrice)}</T></View>
      {p.product.description ? <T color={colors.muted}>{p.product.description}</T> : null}
    </View>
      <PoolLedger pool={p} proposed={canPledge ? Math.min(qty,left) : 0}/>
      {p.status==='THRESHOLD_MET'&&<Reveal identity={p.status}><Badge accent="citrus">Wholesale minimum reached</Badge></Reveal>}
      {existing?<Card>
        <T kind="subhead" accessibilityLiveRegion="polite">Already joined</T>
        <Pair label="Your pledge" value={existing.quantity+' × '+p.product.unit}/>
        <Pair label="Order status" value={orderProgress(existing,now).label}/>
        <Pair label="Order total" value={money(existing.totalPayable)}/>
        {canCheckout(existing,now)&&<Button label="Continue checkout" onPress={()=>openOrder(existing)}/>}
        <Button label="View your order" secondary={canCheckout(existing,now)} onPress={()=>openOrder(existing)}/>
      </Card>:user && (participation.error || !participation.data)?<Status loading={participation.loading} error={participation.error} refresh={participation.refresh}/>:null}
      <Card><T kind="subhead">Collection hub</T><T kind="label">{p.hub.name}</T><T color={colors.muted}>{p.hub.address}</T><T kind="small">{p.hub.instructions}</T></Card>
      {canPledge&&<Card><T kind="subhead">Your pledge</T><Counter value={qty} max={left} onChange={v=>{setError('');setQty(v);}}/><QuoteRows quote={estimateOrder(qty,p.retailPrice,p.wholesalePrice)}/>
        {qty>left&&<ErrorLine message="The pool has fewer units available. Reduce your quantity to continue."/>}
        <Button label="Review and join" disabled={qty>left} onPress={()=>{setError('');setReview(true);}}/>
      </Card>}
      {!user&&joinable&&<AuthGate description="Sign in to pledge units and track your order." returnTo={'/pool/'+id}/>}
      {user?.role && user.role!=='CONSUMER' && joinable && <Card><T>Switch to a consumer account to join this pool.</T></Card>}
      {!joinable&&!existing&&<Card><T kind="label">Pledging is closed</T><T color={colors.muted}>You can still follow the pool timeline.</T></Card>}
      {user&&<ReviewSheet title="Review your pledge" visible={review&&!existing} close={()=>setReview(false)} busy={busy}>
        <T>{qty} × {p.product.unit} · {p.product.name}</T><QuoteRows quote={estimateOrder(qty,p.retailPrice,p.wholesalePrice)}/>
        <T kind="small" color={colors.muted}>Checkout opens when the group reaches its target.</T>
        <ErrorLine message={error || (!joinable?'This pool has closed for new pledges.':qty>left?'Reduce your quantity to continue.':undefined)}/>
        <Button label="Confirm pledge" busy={busy} disabled={!canPledge||qty>left} onPress={()=>void run(join)}/>
        {qty>left&&<Button label="Adjust quantity" secondary onPress={()=>setReview(false)}/>}
        {error&&<Button label="My Pools" secondary onPress={()=>{setReview(false);router.navigate('/pools');}}/>}
      </ReviewSheet>}
      <Card><T kind="subhead">Pool timeline</T><Status error={tracker.error} loading={tracker.loading&&!tracker.data} refresh={tracker.refresh} empty={tracker.data?.events.length===0?'The first milestone will appear here.':undefined}/>{tracker.data && <Timeline events={tracker.data.events}/>}</Card>
    </>}
  </Page>;
}
