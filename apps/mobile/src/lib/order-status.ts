import { isActivePledge, type LedgerState, type Order, type PoolState } from '@byoo/contracts';

const poolLabels: Record<PoolState, string> = {
  FORMING: 'Gathering pledges',
  THRESHOLD_MET: 'Minimum reached',
  LBI_APPROVED: 'Approved for fulfilment',
  DISPATCHED_SIMULATED: 'On the way to the hub',
  DELIVERED_AT_HUB: 'Arrived at the hub',
  COMPLETED: 'Pool complete',
  CANCELLED_EXPIRED: 'Pool expired',
  CANCELLED_MAX_RADIUS_UNVIABLE: 'Pool did not reach its target',
  CANCELLED_LBI_REJECTED: 'Pool approval declined',
};

export const paymentLabels: Record<LedgerState, string> = {
  PENDING_CHECKOUT: 'Awaiting checkout',
  HOLD_SIMULATED: 'Simulated payment held',
  RELEASED_SIMULATED: 'Simulated payment settled',
  REFUNDED_SIMULATED: 'Refund recorded',
  CANCELLED_UNPAID: 'No payment taken',
};

export function poolLabel(status: string) {
  if (status === 'RADIUS_EXPANDED') return 'Pool radius expanded';
  return Object.hasOwn(poolLabels, status) ? poolLabels[status as PoolState] : 'Pool updated';
}

type OrderProgress = Pick<Order, 'status'> & { pool: Pick<Order['pool'], 'status' | 'checkoutDeadline' | 'expiresAt'> };

export function activeOrderForPool<T extends Pick<Order, 'status'> & { pool: Pick<Order['pool'], 'id'> }>(
  orders: readonly T[] | undefined, poolId: string,
) {
  return orders?.find(order=>order.pool.id===poolId&&isActivePledge(order));
}

export function canCheckout(order: OrderProgress, now = Date.now()) {
  return order.status === 'PLEDGED' && order.pool.status === 'THRESHOLD_MET' &&
    order.pool.checkoutDeadline !== null && Math.min(Date.parse(order.pool.checkoutDeadline), Date.parse(order.pool.expiresAt)) > now;
}

export function orderProgress(order: OrderProgress, now = Date.now()) {
  if (order.status === 'READY_FOR_PICKUP' && order.pool.status === 'DELIVERED_AT_HUB') {
    return { label: 'Ready for collection', action: 'Get collection details', priority: 0 };
  }
  if (canCheckout(order, now)) return { label: 'Checkout available', action: 'Continue checkout', priority: 1 };
  if (order.status === 'COLLECTED') return { label: 'Collected', action: 'View order', priority: 3 };
  if (order.status === 'CANCELLED_CHECKOUT_TIMEOUT') return { label: 'Checkout expired', action: 'View order', priority: 3 };
  if (order.status === 'CANCELLED_UNPAID') return { label: 'Order cancelled', action: 'View order', priority: 3 };
  if (order.status === 'PLEDGED' && order.pool.status === 'THRESHOLD_MET') {
    return { label: 'Checkout closed', action: 'View order', priority: 2 };
  }
  return { label: poolLabel(order.pool.status), action: 'Track order', priority: 2 };
}
