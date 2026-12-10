import assert from 'node:assert/strict';
import test from 'node:test';
import type { OrderState, PoolState } from '@byoo/contracts';
import { activeOrderForPool, canCheckout, orderProgress } from '../src/lib/order-status';

const now = Date.parse('2026-12-09T11:00:00Z');
const open = {
  status: 'THRESHOLD_MET' as PoolState,
  checkoutDeadline: '2026-12-09T12:00:00Z',
  expiresAt: '2026-12-09T12:30:00Z',
};

test('finds the current order for an already joined pool without treating a cancellation as a pledge', () => {
  const orders = [
    { id:'cancelled-timeout', status:'CANCELLED_CHECKOUT_TIMEOUT', pool:{ id:'rice' } },
    { id:'cancelled-unpaid', status:'CANCELLED_UNPAID', pool:{ id:'rice' } },
    { id:'other-pool', status:'ESCROW_HELD', pool:{ id:'flour' } },
    { id:'current-order', status:'PLEDGED', pool:{ id:'rice' } },
  ] as const;
  assert.equal(activeOrderForPool(orders,'rice')?.id,'current-order');
  assert.equal(activeOrderForPool(orders.slice(0,3),'rice'),undefined);
  assert.equal(activeOrderForPool(undefined,'rice'),undefined);
});

test('checkout requires an unpaid pledge and closes at the earlier deadline', () => {
  assert.equal(canCheckout({status:'PLEDGED',pool:open},now),true);
  assert.equal(canCheckout({status:'PLEDGED',pool:open},Date.parse(open.checkoutDeadline)),false);
  assert.equal(canCheckout({status:'PLEDGED',pool:{...open,expiresAt:'2026-12-09T10:59:59Z'}},now),false);
  assert.equal(canCheckout({status:'PLEDGED',pool:{...open,checkoutDeadline:null}},now),false);
  assert.equal(canCheckout({status:'ESCROW_HELD',pool:open},now),false);
  assert.equal(canCheckout({status:'PLEDGED',pool:{...open,status:'FORMING'}},now),false);
});

test('prioritizes collection, then checkout, then ordinary tracking', () => {
  const delivered = { ...open, status: 'DELIVERED_AT_HUB' as const };
  const ready = orderProgress({status:'READY_FOR_PICKUP',pool:delivered},now);
  const pay = orderProgress({status:'PLEDGED',pool:open},now);
  const track = orderProgress({status:'ESCROW_HELD',pool:open},now);
  assert.equal(ready.label,'Ready for collection');
  assert.equal(pay.action,'Continue checkout');
  assert.ok(ready.priority<pay.priority && pay.priority<track.priority);
  assert.equal(orderProgress({status:'PLEDGED',pool:open},Date.parse(open.checkoutDeadline)).label,'Checkout closed');
  assert.notEqual(orderProgress({status:'READY_FOR_PICKUP',pool:open},now).label,'Ready for collection');
  for(const status of ['COLLECTED','CANCELLED_CHECKOUT_TIMEOUT','CANCELLED_UNPAID'] as OrderState[]) {
    assert.equal(orderProgress({status,pool:delivered},now).action,'View order');
  }
});
