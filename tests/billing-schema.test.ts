import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const schema = readFileSync(new URL('../db/migrations/001_billing_foundation.sql', import.meta.url), 'utf8');
const commerceSchema = readFileSync(
  new URL('../db/migrations/002_accounts_memberships_and_payment_guards.sql', import.meta.url),
  'utf8',
);

describe('billing persistence foundation', () => {
  it('defines callback, ledger, idempotency, outbox and audit uniqueness', () => {
    expect(schema).toContain('UNIQUE (provider_id, merchant_account_id, provider_event_id)');
    expect(schema).toContain('source_key text NOT NULL UNIQUE');
    expect(schema).toContain('PRIMARY KEY (scope, idempotency_key)');
    expect(schema).toContain('idempotency_key text NOT NULL UNIQUE');
    expect(schema).toContain('billing_admin_audit_logs');
  });

  it('keeps financial facts append-only and balances non-negative', () => {
    expect(schema).toContain('billing_credit_ledger_append_only');
    expect(schema).toContain('billing_admin_audit_append_only');
    expect(schema).toContain('available_balance bigint NOT NULL DEFAULT 0 CHECK (available_balance >= 0)');
    expect(schema).toContain('reserved_balance bigint NOT NULL DEFAULT 0 CHECK (reserved_balance >= 0)');
  });

  it('adds account, subscription, usage and privacy records without storing raw session tokens', () => {
    expect(commerceSchema).toContain('CREATE TABLE accounts');
    expect(commerceSchema).toContain('CREATE TABLE account_identities');
    expect(commerceSchema).toContain('CREATE TABLE account_sessions');
    expect(commerceSchema).toContain('token_digest text NOT NULL UNIQUE');
    expect(commerceSchema).not.toContain('session_token');
    expect(commerceSchema).toContain('CREATE TABLE billing_subscriptions');
    expect(commerceSchema).toContain('CREATE TABLE billing_usage_records');
    expect(commerceSchema).toContain('CREATE TABLE account_privacy_requests');
  });

  it('guards successful payments and cumulative refunds at the database boundary', () => {
    expect(commerceSchema).toContain('billing_one_successful_payment_per_order');
    expect(commerceSchema).toContain('billing_payment_attempt_matches_order');
    expect(commerceSchema).toContain('billing_refund_within_payment_total');
    expect(commerceSchema).toContain("RAISE EXCEPTION 'refund total exceeds payment %'");
  });
});
