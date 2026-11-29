CREATE UNIQUE INDEX byoo_active_pledge_per_member ON "Order" ("poolId", "userId")
  WHERE status NOT IN ('CANCELLED_CHECKOUT_TIMEOUT', 'CANCELLED_UNPAID');
