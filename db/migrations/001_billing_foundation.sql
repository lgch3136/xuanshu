BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE billing_products (
  id text PRIMARY KEY,
  version integer NOT NULL CHECK (version > 0),
  status text NOT NULL CHECK (status IN ('draft', 'active', 'retired')),
  kind text NOT NULL CHECK (kind IN ('subscription', 'credit_pack')),
  definition jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE billing_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_kind text NOT NULL CHECK (subject_kind IN ('guest', 'account')),
  subject_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('draft', 'pending_payment', 'paid', 'fulfilled', 'cancelled', 'expired', 'partially_refunded', 'refunded')),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  currency char(3) NOT NULL CHECK (currency = upper(currency)),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX billing_orders_subject_created_idx ON billing_orders (subject_kind, subject_id, created_at DESC);

CREATE TABLE billing_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES billing_orders(id),
  product_id text NOT NULL,
  product_name text NOT NULL,
  product_snapshot jsonb NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_amount_minor bigint NOT NULL CHECK (unit_amount_minor >= 0),
  line_amount_minor bigint NOT NULL CHECK (line_amount_minor = unit_amount_minor * quantity),
  currency char(3) NOT NULL CHECK (currency = upper(currency))
);

CREATE TABLE billing_payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES billing_orders(id),
  provider_id text NOT NULL,
  merchant_account_id text NOT NULL,
  provider_trade_no text,
  status text NOT NULL CHECK (status IN ('created', 'processing', 'succeeded', 'failed', 'cancelled', 'partially_refunded', 'refunded')),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  currency char(3) NOT NULL CHECK (currency = upper(currency)),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX billing_payment_trade_unique
  ON billing_payment_attempts (provider_id, merchant_account_id, provider_trade_no)
  WHERE provider_trade_no IS NOT NULL;

CREATE TABLE billing_payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id text NOT NULL,
  merchant_account_id text NOT NULL,
  provider_event_id text NOT NULL,
  payment_attempt_id uuid REFERENCES billing_payment_attempts(id),
  event_kind text NOT NULL,
  payload_digest text NOT NULL,
  signature_valid boolean NOT NULL,
  processing_status text NOT NULL CHECK (processing_status IN ('received', 'applied', 'ignored', 'rejected', 'manual_review')),
  rejection_reason text,
  occurred_at timestamptz,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, merchant_account_id, provider_event_id)
);

CREATE TABLE billing_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES billing_orders(id),
  payment_attempt_id uuid NOT NULL REFERENCES billing_payment_attempts(id),
  provider_refund_no text,
  status text NOT NULL CHECK (status IN ('requested', 'approved', 'processing', 'succeeded', 'failed', 'rejected', 'cancelled')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency = upper(currency)),
  reason_code text NOT NULL,
  requested_by text NOT NULL,
  approved_by text,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX billing_refund_trade_unique
  ON billing_refunds (payment_attempt_id, provider_refund_no)
  WHERE provider_refund_no IS NOT NULL;

CREATE TABLE billing_entitlement_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id text NOT NULL,
  access_plan_id text NOT NULL,
  source_type text NOT NULL,
  source_id text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_type, source_id, access_plan_id),
  CHECK (ends_at IS NULL OR ends_at > starts_at)
);

CREATE TABLE billing_credit_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id text NOT NULL UNIQUE,
  available_balance bigint NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  reserved_balance bigint NOT NULL DEFAULT 0 CHECK (reserved_balance >= 0),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE billing_credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES billing_credit_accounts(id),
  source_key text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('grant', 'reserve', 'settle', 'release')),
  amount bigint NOT NULL CHECK (amount > 0),
  available_delta bigint NOT NULL,
  reserved_delta bigint NOT NULL,
  grant_reason text,
  reservation_source_key text,
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (kind = 'grant' AND available_delta = amount AND reserved_delta = 0 AND reservation_source_key IS NULL) OR
    (kind = 'reserve' AND available_delta = -amount AND reserved_delta = amount AND reservation_source_key IS NULL) OR
    (kind = 'settle' AND available_delta = 0 AND reserved_delta = -amount AND reservation_source_key IS NOT NULL) OR
    (kind = 'release' AND available_delta = amount AND reserved_delta = -amount AND reservation_source_key IS NOT NULL)
  )
);

CREATE INDEX billing_credit_ledger_account_time_idx ON billing_credit_ledger (account_id, occurred_at, id);

CREATE TABLE billing_idempotency_keys (
  scope text NOT NULL,
  idempotency_key text NOT NULL,
  subject_id text NOT NULL,
  request_digest text NOT NULL,
  response_status integer,
  response_body jsonb,
  resource_type text,
  resource_id text,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, idempotency_key)
);

CREATE TABLE billing_outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  topic text NOT NULL,
  aggregate_type text NOT NULL,
  aggregate_id text NOT NULL,
  event_type text NOT NULL,
  schema_version integer NOT NULL DEFAULT 1 CHECK (schema_version > 0),
  payload jsonb NOT NULL,
  occurred_at timestamptz NOT NULL,
  available_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  last_error text
);

CREATE INDEX billing_outbox_pending_idx ON billing_outbox_events (available_at, id) WHERE delivered_at IS NULL;

CREATE TABLE billing_admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type text NOT NULL,
  actor_id text NOT NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  request_id text NOT NULL,
  reason text,
  result text NOT NULL,
  before_digest text,
  after_digest text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION billing_reject_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER billing_credit_ledger_append_only
  BEFORE UPDATE OR DELETE ON billing_credit_ledger
  FOR EACH ROW EXECUTE FUNCTION billing_reject_mutation();

CREATE TRIGGER billing_admin_audit_append_only
  BEFORE UPDATE OR DELETE ON billing_admin_audit_logs
  FOR EACH ROW EXECUTE FUNCTION billing_reject_mutation();

COMMIT;
