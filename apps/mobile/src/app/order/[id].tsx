import { ReviewSheet, Timeline } from '@/components/order-ledger';
import { JazzCashSandbox } from '@/components/jazzcash-sandbox';
import React,{useEffect,useRef,useState} from 'react';
import { AppState,View } from 'react-native';
import { router,useLocalSearchParams } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { ShieldCheck } from 'lucide-react-native';
import { Reveal } from '@/components/motion';
import { useLivePool } from '@/lib/live';
import type {Order, PaymentMethod,Tracker} from '@byoo/contracts';
import { Badge,Back,Button,Card,Chip,ErrorLine,Page,Pair,Status,T,row } from '@/components/ui';
import { AuthGate,QuoteRows } from '@/components/market';
import { ProductPhoto } from '@/components/product-photo';
import { useByoo } from '@/lib/state';
import { api,requestKey } from '@/lib/api';
import { useAction,useResource } from '@/lib/resource';
import { money,readable } from '@/lib/format';
import { enablePush } from '@/lib/push';
export default function OrderScreen(){
  const {id,joined}=useLocalSearchParams<{id:string;joined?:string}>();
  const {user,local,setLocal,colors}=useByoo(); const resource=useResource<Order>(user?'/escrow/orders/'+encodeURIComponent(id):null,15000),o=resource.data;
  const tracker=useResource<Tracker>(o?'/pools/'+o.pool.id+'/tracker':null,15000);
  const [method,setMethod]=useState<PaymentMethod>('JAZZCASH'), [showReview,setReview]=useState(false),[code,setCode]=useState<{code:string;expiresAt:string|null}|null>(null),[dismiss,setDismiss]=useState(false);
  const [now,setNow]=useState(() => Date.now());
  const deadline=o?.pool.checkoutDeadline;
  useEffect(()=>{
    if(!deadline)return;
    const timer=setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[deadline]);
  const checkout=useAction(),handover=useAction(),push=useAction();const key=useRef({method:'',id:''});
  useEffect(()=>{if(!code)return;const clear=()=>setCode(null);const timer=code.expiresAt ? setTimeout(clear,Math.max(0,Date.parse(code.expiresAt)-Date.now())) : undefined;const off=AppState.addEventListener('change',state=>{if(state!=='active')clear();});return ()=>{clearTimeout(timer);off.remove();};},[code]);
  useLivePool(o?.pool.id,()=>{void resource.refresh();void tracker.refresh();});
  async function pay(){
    if(key.current.method!==method)key.current={method,id:requestKey()};
    await api('/escrow/checkout',{orderId:id,method},key.current.id);setReview(false);await resource.refresh();await tracker.refresh();
  }
  return <Page refresh={resource.refresh}><Back label="My Pools"/><T kind="hero">Order tracker</T>{!user?<AuthGate description="Sign in to see this private order." returnTo={'/order/'+id}/>:<>
    <Status loading={resource.loading&&!o} error={resource.error} refresh={resource.refresh}/>
    {o&&<><View style={{ gap: 13 }}><View style={[row,{alignItems:'center',gap:14}]}>
      <ProductPhoto product={o.pool.product} style={{width:85,height:100,borderRadius:11}}/>
      <View style={{flex:1,gap:4}}><Badge>{readable(o.status)}</Badge><T kind="subhead">{o.pool.product.name}</T>
        <T kind="small" color={colors.muted}>{o.quantity} × {o.pool.product.unit} · {o.pool.sector}</T></View></View>
      <Pair label="Pool status" value={readable(o.pool.status)}/><Pair label="Ledger" value={readable(o.ledgerState)}/></View>
      {joined==='1'&&!local.pushEnabled&&!dismiss&&<Card><T kind="subhead">Get pool updates</T><T color={colors.muted}>Receive a notification when checkout or hub collection needs your attention.</T><ErrorLine message={push.error}/><Button label="Enable notifications" busy={push.busy} onPress={()=>void push.run(async()=>{await enablePush();setLocal({pushEnabled:true});})}/><Button secondary label="Maybe later" onPress={()=>setDismiss(true)}/></Card>}
      <Card><T kind="subhead">Your order</T><QuoteRows quote={o}/>{o.refundedAmount>0&&<Pair label="Simulated refund" value={money(o.refundedAmount)}/>}</Card>
      {o.status==='PLEDGED'&&o.pool.status==='FORMING'&&<Card><T kind="subhead">Waiting for the group</T><T color={colors.muted}>Checkout opens when the minimum order quantity is reached.</T></Card>}
      {o.status==='PLEDGED'&&o.pool.status==='THRESHOLD_MET'&&deadline&&Date.parse(deadline)>now&&<Card><T kind="subhead">Simulated checkout</T><T kind="small" color={colors.muted}>Choose a simulated wallet. No real money moves.</T><View style={row}>{(['JAZZCASH','EASYPAISA'] as const).map(v=><Chip key={v} active={method===v} label={v==='JAZZCASH'?'JazzCash':'Easypaisa'} onPress={()=>{setMethod(v);setReview(false);}}/>)}</View>
      <Button label="Review checkout" onPress={()=>setReview(true)}/>
      <ReviewSheet title="Review checkout" visible={showReview} close={()=>setReview(false)} busy={checkout.busy}>
        <T color={colors.muted}>{o.pool.product.name} · {o.quantity} × {o.pool.product.unit}</T><QuoteRows quote={o}/>
        <Pair label="Simulated wallet" value={method==='JAZZCASH'?'JazzCash':'Easypaisa'}/>
        <ErrorLine message={checkout.error}/><Button label="Confirm simulated payment" busy={checkout.busy} onPress={()=>void checkout.run(pay)}/>
      </ReviewSheet></Card>}
      <JazzCashSandbox key={id} orderId={id} eligible={o.status==='PLEDGED' && o.pool.status==='THRESHOLD_MET' && !!deadline && Date.parse(deadline)>now}/>
      {o.paymentReference&&<Card><Reveal identity={o.ledgerState}><View style={row}><ShieldCheck color={colors.success}/><T kind="subhead">Payment receipt</T></View></Reveal><Pair label="Wallet" value={readable(o.method||'')}/><T selectable kind="mono">{o.paymentReference}</T></Card>}
      <Card><T kind="subhead">Pool timeline</T><Status loading={tracker.loading&&!tracker.data} error={tracker.error} refresh={tracker.refresh} empty={tracker.data?.events.length===0?'Awaiting the first event.':undefined}/>{tracker.data && <Timeline events={tracker.data.events}/>}</Card>
      <Card><T kind="subhead">Collection hub</T><T kind="label">{o.pool.hub.name}</T><T color={colors.muted}>{o.pool.hub.address}</T><T kind="small">{o.pool.hub.instructions}</T>
        {o.status==='READY_FOR_PICKUP'&&<><ErrorLine message={handover.error}/>{code?<><View style={{alignSelf:'center',padding:12,backgroundColor:'white'}}><QRCode value={JSON.stringify({orderId:id,code:code.code})} size={142}/></View><T accessibilityLiveRegion="polite" kind="title" style={{textAlign:'center',fontFamily:'DMMono',letterSpacing:9}}>{code.code}</T><T kind="small">{code.expiresAt ? 'Expires '+new Date(code.expiresAt).toLocaleTimeString()+'. ' : 'Valid until collection. '}Show only at the hub.</T><Button secondary label="Hide code" onPress={()=>setCode(null)}/></>:<Button label="Reveal collection code" busy={handover.busy} onPress={()=>void handover.run(async()=>setCode(await api('/orders/'+id+'/handover')))}/>}</>}
      </Card>
      {['ESCROW_HELD','READY_FOR_PICKUP','COLLECTED'].includes(o.status)&&o.ledgerState!=='REFUNDED_SIMULATED'&&<Button secondary label="Report a problem" onPress={()=>router.push({pathname:'/dispute/[id]',params:{id}})}/>}
    </>}
  </>}</Page>;
}
