BEGIN;

ALTER TABLE billing_products DROP CONSTRAINT billing_products_kind_check;
ALTER TABLE billing_products
  ADD CONSTRAINT billing_products_kind_check
  CHECK (kind IN ('subscription', 'credit_pack', 'lifetime_access'));

CREATE TABLE accounts (
  id text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('active', 'suspended', 'pending_deletion', 'deleted')),
  display_name text,
  locale text NOT NULL DEFAULT 'zh-CN',
  timezone text NOT NULL DEFAULT 'Asia/Shanghai',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK ((status = 'deleted') = (deleted_at IS NOT NULL))
);

CREATE TABLE account_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id text NOT NULL REFERENCES accounts(id),
  provider_id text NOT NULL,
  provider_subject_id text NOT NULL,
  verified_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, provider_subject_id)
);

CREATE INDEX account_identities_account_idx ON account_identities (account_id);

CREATE TABLE account_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id text NOT NULL REFERENCES accounts(id),
  token_digest text NOT NULL UNIQUE CHECK (token_digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  revoke_reason text,
  CHECK (expires_at > created_at),
  CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL))
);

CREATE INDEX account_sessions_active_idx
  ON account_sessions (account_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE account_roles (
  account_id text NOT NULL REFERENCES accounts(id),
  role text NOT NULL CHECK (role IN ('customer', 'support', 'finance', 'operator', 'security_admin')),
  granted_by text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  PRIMARY KEY (account_id, role)
);

CREATE TABLE account_privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id text NOT NULL REFERENCES accounts(id),
  request_kind text NOT NULL CHECK (request_kind IN ('export', 'delete')),
  status text NOT NULL CHECK (status IN ('requested', 'verified', 'processing', 'completed', 'rejected')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  result_reference text,
  CHECK ((status = 'completed') = (completed_at IS NOT NULL))
);

CREATE TABLE billing_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id text NOT NULL REFERENCES accounts(id),
  product_id text NOT NULL REFERENCES billing_products(id),
  provider_id text NOT NULL,
  merchant_account_id text NOT NULL,
  provider_subscription_no text NOT NULL,
  status text NOT NULL CHECK (status IN ('trialing', 'active', 'past_due', 'paused', 'cancelled', 'expired')),
  current_period_starts_at timestamptz NOT NULL,
  current_period_ends_at timestamptz NOT NULL,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  cancelled_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, merchant_account_id, provider_subscription_no),
  CHECK (current_period_ends_at > current_period_starts_at)
);

CREATE UNIQUE INDEX billing_subscription_active_product_unique
  ON billing_subscriptions (account_id, product_id)
  WHERE status IN ('trialing', 'active', 'past_due', 'paused');

CREATE TABLE billing_usage_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id text NOT NULL REFERENCES accounts(id),
  feature_id text NOT NULL,
  source_key text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('reserved', 'settled', 'released', 'failed')),
  units integer NOT NULL CHECK (units > 0),
  reserved_credits integer NOT NULL CHECK (reserved_credits >= 0),
  settled_credits integer CHECK (settled_credits >= 0 AND settled_credits <= reserved_credits),
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  CHECK ((status = 'settled') = (settled_at IS NOT NULL))
);

CREATE INDEX billing_usage_account_created_idx
  ON billing_usage_records (account_id, created_at DESC);

CREATE UNIQUE INDEX billing_one_successful_payment_per_order
  ON billing_payment_attempts (order_id)
  WHERE status IN ('succeeded', 'partially_refunded', 'refunded');

CREATE OR REPLACE FUNCTION billing_validate_payment_attempt() RETURNS trigger AS $$
DECLARE
  order_amount bigint;
  order_currency char(3);
BEGIN
  SELECT amount_minor, currency
    INTO order_amount, order_currency
    FROM billing_orders
    WHERE id = NEW.order_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'billing order % does not exist', NEW.order_id;
  END IF;
  IF NEW.amount_minor <> order_amount OR NEW.currency <> order_currency THEN
    RAISE EXCEPTION 'payment amount or currency does not match order %', NEW.order_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER billing_payment_attempt_matches_order
  BEFORE INSERT OR UPDATE OF order_id, amount_minor, currency ON billing_payment_attempts
  FOR EACH ROW EXECUTE FUNCTION billing_validate_payment_attempt();

CREATE OR REPLACE FUNCTION billing_validate_refund_total() RETURNS trigger AS $$
DECLARE
  payment_order_id uuid;
  payment_amount bigint;
  payment_currency char(3);
  claimed_amount bigint;
BEGIN
  SELECT order_id, amount_minor, currency
    INTO payment_order_id, payment_amount, payment_currency
    FROM billing_payment_attempts
    WHERE id = NEW.payment_attempt_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'payment attempt % does not exist', NEW.payment_attempt_id;
  END IF;
  IF NEW.order_id <> payment_order_id OR NEW.currency <> payment_currency THEN
    RAISE EXCEPTION 'refund order or currency does not match payment %', NEW.payment_attempt_id;
  END IF;

  SELECT COALESCE(sum(amount_minor), 0)
    INTO claimed_amount
    FROM billing_refunds
    WHERE payment_attempt_id = NEW.payment_attempt_id
      AND id <> NEW.id
      AND status NOT IN ('failed', 'rejected', 'cancelled');

  IF NEW.status NOT IN ('failed', 'rejected', 'cancelled') THEN
    claimed_amount := claimed_amount + NEW.amount_minor;
  END IF;
  IF claimed_amount > payment_amount THEN
    RAISE EXCEPTION 'refund total exceeds payment %', NEW.payment_attempt_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER billing_refund_within_payment_total
  BEFORE INSERT OR UPDATE OF payment_attempt_id, order_id, status, amount_minor, currency ON billing_refunds
  FOR EACH ROW EXECUTE FUNCTION billing_validate_refund_total();

COMMIT;
