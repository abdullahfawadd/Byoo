import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';
import type { Order, Tracker } from '@byoo/contracts';
import { CollectionPass } from '@/components/collection-pass';
import { initStripe, initPaymentSheet, presentPaymentSheet } from '@stripe/stripe-react-native';
import { AuthGate, QuoteRows } from '@/components/market';
import { Reveal } from '@/components/motion';
import { ReviewSheet, Timeline } from '@/components/order-ledger';
import { ProductPhoto } from '@/components/product-photo';
import { Badge, Back, Button, Card, ErrorLine, Page, Pair, Status, T, row } from '@/components/ui';
import { ApiError, api, requestKey } from '@/lib/api';
import { money, remaining } from '@/lib/format';
import { useLivePool } from '@/lib/live';
import { canCheckout, orderProgress, paymentLabels, poolLabel } from '@/lib/order-status';
import { enablePush } from '@/lib/push';
import { useAction, useResource, useScreenClock } from '@/lib/resource';
import { useByoo } from '@/lib/state';


function CollectionHub({ order, refresh }: { order: Order; refresh: () => void }) {
  const { colors, user } = useByoo();
  const directions = useAction();
  const hub = order.pool.hub;
  const ready = order.status === 'READY_FOR_PICKUP' && order.pool.status === 'DELIVERED_AT_HUB';
  async function openDirections() {
    try {
      const destination = encodeURIComponent(`${hub.lat},${hub.lng}`);
      await Linking.openURL('https://www.google.com/maps/dir/?api=1&destination='+destination);
    } catch {
      throw new Error('Directions couldn’t open. Copy the hub address into a maps app.');
    }
  }
  return <Card style={ready ? { backgroundColor: colors.lavender, borderWidth: 1, borderRadius: 18, padding: 16, borderColor: colors.border } : undefined}>
    <T kind="subhead">{ready ? 'Ready for collection' : 'Collection hub'}</T>
    <T kind="label">{hub.name}</T>
    <T selectable color={colors.muted}>{hub.address}</T>
    {hub.instructions ? <T kind="small">{hub.instructions}</T> : null}
    {ready&&<CollectionPass key={user?.id+':'+order.id} orderId={order.id} onUnavailable={refresh}/>}
    <ErrorLine message={directions.error}/>
    <Button secondary label="Get directions" busy={directions.busy} onPress={()=>void directions.run(openDirections)}/>
  </Card>;
}

export default function OrderScreen() {
  const { id, joined } = useLocalSearchParams<{ id: string; joined?: string }>();
  const { user, local, setLocal, colors } = useByoo();
  const resource = useResource<Order>(user ? '/escrow/orders/'+encodeURIComponent(id) : null, 15000, user?.id);
  const order = resource.data;
  const tracker = useResource<Tracker>(order ? '/pools/'+order.pool.id+'/tracker' : null, 15000);
  const [submitted,setSubmitted]=useState(false);
  const [showReview, setReview] = useState(false);
  const [dismiss, setDismiss] = useState(false);
  const checkout = useAction();
  const push = useAction();
  const key = useRef({ signature: '', id: '' });
  const deadline = order?.status === 'PLEDGED' ? order.pool.checkoutDeadline : null;
  const now = useScreenClock(deadline ? 1000 : 0);
  const checkoutAvailable = Boolean(order && canCheckout(order, now));
  const ready = order?.status === 'READY_FOR_PICKUP' && order.pool.status === 'DELIVERED_AT_HUB';

  function refresh() {
    void resource.refresh();
    void tracker.refresh();
  }
  useLivePool(order?.pool.id, refresh);

  async function pay() {
    if (!order || !canCheckout(order)) {
      refresh();
      throw new Error('Checkout has closed. Check the latest order status.');
    }
    const signature = [user?.id, id].join('|');
    if (key.current.signature !== signature) key.current = { signature, id: requestKey() };
    try {
      const config=await api<{publishableKey:string;clientSecret:string}>('/payments/intent',{orderId:id},key.current.id);
      await initStripe({publishableKey:config.publishableKey,urlScheme:'byoo'});
      const setup=await initPaymentSheet({merchantDisplayName:'Byoo · Test payment',paymentIntentClientSecret:config.clientSecret,returnURL:'byoo://stripe-redirect'});
      if(setup.error)throw new Error(setup.error.message);
      const result=await presentPaymentSheet();
      if(result.error)throw new Error(result.error.message);
      setSubmitted(true);
      refresh();
      setReview(false);
      void tracker.refresh();
    } catch (error) {
      const latest = await resource.refresh();
      if (latest?.id === id && latest.ledgerState === 'HOLD_SIMULATED') {
        setReview(false);
        void tracker.refresh();
        return;
      }
      if (error instanceof ApiError && error.code === 'CHECKOUT_WINDOW_CLOSED') {
        setReview(false);
        throw new Error('Checkout has closed. Check the latest order status.');
      }
      throw error;
    }
  }

  return <Page refresh={refresh} refreshing={resource.loading && Boolean(order)}>
    <Back label="My Pools" onPress={()=>router.navigate('/pools')}/>
    {!user ? <AuthGate title="Your order" description="Sign in to see this private order." returnTo={'/order/'+id}/> : <>
      <Status loading={resource.loading&&!order} error={resource.error} refresh={refresh}/>
      {order&&<>
        <View style={styles.summary}>
          <View style={[row, styles.product]}>
            <ProductPhoto product={order.pool.product} style={styles.photo}/>
            <View style={styles.title}>
              <Badge accent={ready || checkoutAvailable ? 'citrus' : 'lavender'}>{orderProgress(order,now).label}</Badge>
              <T kind="title" accessibilityRole="header">{order.pool.product.name}</T>
              <T kind="small" color={colors.muted}>{order.quantity} × {order.pool.product.unit} · {order.pool.sector}</T>
            </View>
          </View>
          {joined==='1'&&<T kind="label" accessibilityLiveRegion="polite">Your pledge has been added.</T>}
          <Pair label="Group progress" value={order.pool.currentQuantity+' of '+order.pool.targetMoq+' units'}/>
          <Pair label="Pool status" value={poolLabel(order.pool.status)}/>
          <Pair label="Payment" value={order.payment ? 'Stripe test · '+order.payment.state.replaceAll('_',' ') : order.method?'Historical demo':paymentLabels[order.ledgerState]}/>
          {order.payment?.paidAt&&<Pair label="Test supplier transfer" value={order.payment.transferState.replaceAll('_',' ')}/>}
        </View>
        {ready&&<CollectionHub order={order} refresh={refresh}/>}
        {checkoutAvailable&&deadline&&<Card>
          <T kind="subhead">Stripe sandbox</T>
          <T kind="small" color={colors.muted}>No real money moves. Use test cards only.</T>
          <Pair label="Time left" value={remaining(deadline, now)}/>
          {submitted&&order.payment?.state!=='failed'&&<T accessibilityLiveRegion="polite">Waiting for Stripe confirmation. Pull down to refresh.</T>}
          <Button label="Review checkout" onPress={()=>{checkout.setError('');setReview(true);}}/>
        </Card>}
        {!showReview&&<ErrorLine message={checkout.error}/>}
        <ReviewSheet title="Review checkout" visible={showReview} close={()=>setReview(false)} busy={checkout.busy}>
          <T color={colors.muted}>{order.pool.product.name} · {order.quantity} × {order.pool.product.unit}</T>
          <QuoteRows quote={order}/>
          <Pair label="Provider" value="Stripe sandbox"/>
          <ErrorLine message={checkout.error || (!checkoutAvailable ? 'Checkout has closed.' : undefined)}/>
          <Button label="Pay with Stripe · Test" busy={checkout.busy} disabled={!checkoutAvailable} onPress={()=>void checkout.run(pay)}/>
        </ReviewSheet>
        {order.status==='PLEDGED'&&order.pool.status==='FORMING'&&<Card>
          <T kind="subhead">Waiting for the group</T>
          <T color={colors.muted}>Checkout opens when the group reaches the wholesale minimum.</T>
        </Card>}
        {!checkoutAvailable && order.status==='PLEDGED' && order.pool.status==='THRESHOLD_MET' && <T color={colors.muted}>The checkout deadline has passed. The tracker will update when the pool finishes processing unpaid orders.</T>}
        {order.paymentReference&&<Card>
          <Reveal identity={order.ledgerState}><View style={row}><ShieldCheck color={colors.success}/><T kind="subhead">Payment details</T></View></Reveal>
          <Pair label="Provider" value={order.payment?'Stripe sandbox':'Historical demo'}/>
          {order.payment?.paidAt&&<Pair label="Paid" value={new Date(order.payment.paidAt).toLocaleString()}/>}
          {order.payment?.receipt&&<Button secondary label="Open Stripe receipt" onPress={()=>void Linking.openURL(order.payment!.receipt!)}/>}
          <Pair label="Total" value={money(order.totalPayable)}/>
          <T selectable kind="mono">{order.paymentReference}</T>
        </Card>}
        <Card><T kind="subhead">Your order</T><QuoteRows quote={order}/>{order.refundedAmount>0&&<Pair label="Refund" value={money(order.refundedAmount)}/>}</Card>
        {joined==='1'&&!local.pushEnabled&&!dismiss&&<Card>
          <T kind="subhead">Get pool updates</T>
          <T color={colors.muted}>Receive a notification when checkout or collection is ready.</T>
          <ErrorLine message={push.error}/>
          <Button label="Enable notifications" busy={push.busy} onPress={()=>void push.run(async()=>{await enablePush();setLocal({pushEnabled:true});})}/>
          <Button secondary label="Maybe later" onPress={()=>setDismiss(true)}/>
        </Card>}
        <Card><T kind="subhead">Pool timeline</T>
          <Status loading={tracker.loading&&!tracker.data} error={tracker.error} refresh={tracker.refresh} empty={tracker.data?.events.length===0?'The first milestone will appear here.':undefined}/>
          {tracker.data&&<Timeline events={tracker.data.events}/>}
        </Card>
        {!ready&&<CollectionHub order={order} refresh={refresh}/>}
        {['ESCROW_HELD','READY_FOR_PICKUP','COLLECTED'].includes(order.status)&&order.ledgerState!=='REFUNDED_SIMULATED'&&
          <Button secondary label="Report a problem" onPress={()=>router.push({pathname:'/dispute/[id]',params:{id}})}/>}
      </>}
    </>}
  </Page>;
}

const styles=StyleSheet.create({
  summary:{gap:10},
  product:{gap:14,alignItems:'center',marginBottom:4},
  photo:{width:82,height:96,borderRadius:12},
  title:{flex:1,gap:5},
});
