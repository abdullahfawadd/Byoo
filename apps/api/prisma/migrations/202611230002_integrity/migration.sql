-- Store WGS84 points as geography so distance and join predicates use metres.
CREATE FUNCTION byoo_pool_center() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.center := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat),4326)::geography;
  RETURN NEW;
END $$;
CREATE TRIGGER byoo_center BEFORE INSERT OR UPDATE OF lat,lng ON "Pool"
  FOR EACH ROW EXECUTE FUNCTION byoo_pool_center();
CREATE INDEX byoo_pool_center_gist ON "Pool" USING gist (center);
CREATE UNIQUE INDEX byoo_forming_sector_sku ON "Pool"(sector,"productId") WHERE status='FORMING';
CREATE UNIQUE INDEX byoo_open_dispute ON "Dispute"("orderId") WHERE status IN ('OPEN','UNDER_REVIEW');
ALTER TABLE "Pool" ADD CONSTRAINT byoo_moq CHECK (moq>0 AND quantity BETWEEN 0 AND moq),
  ADD CONSTRAINT byoo_radius CHECK ("radiusKm" BETWEEN 2.5 AND 10),
  ADD CONSTRAINT byoo_pool_prices CHECK (wholesale>0 AND retail>=wholesale),
  ADD CONSTRAINT byoo_lifetime CHECK ("expiresAt">"createdAt" AND "expiresAt"<="createdAt"+interval '72 hours'),
  ADD CONSTRAINT byoo_coordinates CHECK (lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180),
  ADD CONSTRAINT byoo_pool_states CHECK(status IN ('FORMING','THRESHOLD_MET','LBI_APPROVED','DISPATCHED_SIMULATED','DELIVERED_AT_HUB','COMPLETED','CANCELLED_EXPIRED','CANCELLED_MAX_RADIUS_UNVIABLE','CANCELLED_LBI_REJECTED'));
ALTER TABLE "Order" ADD CONSTRAINT byoo_order_quantity CHECK (quantity>0 AND fee=4000 AND wholesale>0 AND retail>=wholesale),
  ADD CONSTRAINT byoo_refund_cap CHECK (refunded BETWEEN 0 AND quantity::bigint*wholesale+fee),
  ADD CONSTRAINT byoo_order_states CHECK(status IN ('PLEDGED','ESCROW_HELD','CANCELLED_CHECKOUT_TIMEOUT','CANCELLED_UNPAID','READY_FOR_PICKUP','COLLECTED')),
  ADD CONSTRAINT byoo_escrow_states CHECK("escrowState" IN ('PENDING_CHECKOUT','HOLD_SIMULATED','RELEASED_SIMULATED','REFUNDED_SIMULATED','CANCELLED_UNPAID'));
ALTER TABLE "Stock" ADD CONSTRAINT byoo_nonnegative_stock CHECK(available>=0);
ALTER TABLE "LedgerEntry" ADD CONSTRAINT byoo_known_account CHECK(account IN ('CONSUMER','CONSUMER_HOLD','SUPPLIER','LBI','PLATFORM'));
ALTER TABLE "User" ADD CONSTRAINT byoo_roles CHECK(role IN ('CONSUMER','LBI_ADMIN','PLATFORM_ADMIN'));
CREATE FUNCTION byoo_pool_price_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD."productId",OLD.moq,OLD.wholesale,OLD.retail,OLD."createdAt",OLD.sector,OLD.lat,OLD.lng)
    IS DISTINCT FROM (NEW."productId",NEW.moq,NEW.wholesale,NEW.retail,NEW."createdAt",NEW.sector,NEW.lat,NEW.lng)
  THEN RAISE EXCEPTION 'Published pool terms are immutable'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER byoo_pool_price_lock BEFORE UPDATE ON "Pool" FOR EACH ROW EXECUTE FUNCTION byoo_pool_price_lock();
CREATE FUNCTION byoo_immutable_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Append-only records cannot be modified'; END $$;
CREATE TRIGGER byoo_audit_immutable BEFORE UPDATE OR DELETE ON "Audit" FOR EACH ROW EXECUTE FUNCTION byoo_immutable_record();
CREATE TRIGGER byoo_ledger_immutable BEFORE UPDATE OR DELETE ON "LedgerEntry" FOR EACH ROW EXECUTE FUNCTION byoo_immutable_record();
CREATE FUNCTION byoo_check_posting() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT COALESCE(sum(amount),0) FROM "LedgerEntry" WHERE "groupId"=NEW."groupId" AND "orderId"=NEW."orderId")<>0
  THEN RAISE EXCEPTION 'Unbalanced ledger posting'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER byoo_balanced_posting AFTER INSERT ON "LedgerEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION byoo_check_posting();
CREATE FUNCTION byoo_record_outbox() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."poolId" IS NOT NULL AND NEW.type IN ('FORMING','ORDER_PLEDGED','THRESHOLD_MET','LBI_APPROVED','DISPATCHED_SIMULATED','DELIVERED_AT_HUB','COMPLETED','CANCELLED_EXPIRED','CANCELLED_MAX_RADIUS_UNVIABLE','CANCELLED_LBI_REJECTED','RADIUS_EXPANDED','COLLECTED') THEN
    INSERT INTO "Outbox"(id,"poolId",event) VALUES (NEW.id,NEW."poolId",NEW.type);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER byoo_outbox AFTER INSERT ON "Audit" FOR EACH ROW EXECUTE FUNCTION byoo_record_outbox();
