import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRODUCT_CATALOG,
  InvalidBillingTransitionError,
  assertOrderTransition,
  buildPaymentCallbackIdempotencyKey,
  canTransitionOrder,
  canTransitionPayment,
  canTransitionRefund,
  createCreditLedger,
  formatCatalogPrice,
  getAccessPlan,
  getCreditBalance,
  grantCredits,
  hasEntitlement,
  releaseCredits,
  reserveCredits,
  settleCredits,
  toOutboxMessage,
  transitionOrder,
  transitionPayment,
  transitionRefund,
  validateProductCatalog,
  validateVerifiedPaymentWebhook,
  type CreditLedger,
  type ExpectedPaymentCallback,
  type Order,
  type Payment,
  type ProductCatalog,
  type Refund,
} from '../lib/billing';

const now = '2026-07-13T08:00:00.000Z';

function grant(ledger: CreditLedger, accountId = 'account-1'): CreditLedger {
  return grantCredits(ledger, {
    entryId: `entry-grant-${accountId}`,
    accountId,
    sourceKey: `purchase:${accountId}:order-1`,
    amount: 100,
    reason: 'purchase',
    occurredAt: now,
  });
}

describe('billing product catalog', () => {
  it('formats minor units by currency without rounding or inventing a price', () => {
    const price = (amountMinor: number, currency: string) =>
      formatCatalogPrice({ kind: 'fixed', money: { amountMinor, currency } });
    expect(price(2900, 'CNY')).toBe('29.00 CNY');
    expect(price(2900, 'JPY')).toBe('2900 JPY');
    expect(price(5, 'KWD')).toBe('0.005 KWD');
    expect(price(Number.MAX_SAFE_INTEGER, 'CNY')).toBe('90071992547409.91 CNY');
    expect(price(100, 'invalid')).toBe('价格待核对');
    expect(formatCatalogPrice({ kind: 'unconfigured' })).toBe('待定价');
  });

  it('defines progressive access for guest, free, monthly, and lifetime plans', () => {
    const guest = getAccessPlan(DEFAULT_PRODUCT_CATALOG, 'guest');
    const free = getAccessPlan(DEFAULT_PRODUCT_CATALOG, 'registered_free');
    const monthly = getAccessPlan(DEFAULT_PRODUCT_CATALOG, 'member_monthly');
    const lifetime = getAccessPlan(DEFAULT_PRODUCT_CATALOG, 'member_lifetime');

    expect(guest?.entitlements).toEqual(
      expect.arrayContaining(['chart.create', 'library.read', 'reading.local']),
    );
    expect(free?.entitlements).toEqual(
      expect.arrayContaining([...(guest?.entitlements ?? [])]),
    );
    expect(monthly?.entitlements).toEqual(
      expect.arrayContaining([...(free?.entitlements ?? [])]),
    );
    expect(lifetime?.entitlements).toEqual(
      expect.arrayContaining([...(monthly?.entitlements ?? [])]),
    );
    expect(hasEntitlement(monthly!, 'reading.ai')).toBe(true);
    expect(free?.limits.signupAiCredits).toBe(3);
    expect(monthly?.limits.monthlyAiCredits).toBe(30);
    expect(lifetime?.limits.monthlyAiCredits).toBe(0);
    expect(lifetime?.limits.savedCharts).toBe('unlimited');
  });

  it('keeps every phase-one paid product in draft with no pretend price', () => {
    expect(DEFAULT_PRODUCT_CATALOG.products.map(product => product.kind)).toEqual([
      'credit_pack',
      'subscription',
      'lifetime_access',
    ]);
    expect(DEFAULT_PRODUCT_CATALOG.products).toHaveLength(3);
    for (const product of DEFAULT_PRODUCT_CATALOG.products) {
      expect(product.status).toBe('draft');
      expect(product.price).toEqual({ kind: 'unconfigured' });
    }
    expect(validateProductCatalog(DEFAULT_PRODUCT_CATALOG)).toEqual([]);
  });

  it('reports duplicate ids, missing plans, invalid credit packs, and unpriced active products', () => {
    const invalidCatalog: ProductCatalog = {
      version: 'invalid-test',
      accessPlans: [
        DEFAULT_PRODUCT_CATALOG.accessPlans[0],
        DEFAULT_PRODUCT_CATALOG.accessPlans[1],
        DEFAULT_PRODUCT_CATALOG.accessPlans[0],
      ],
      products: [
        {
          id: 'duplicate-product',
          name: 'Broken subscription',
          kind: 'subscription',
          status: 'active',
          purchaseEligibility: 'registered_only',
          billingPeriod: 'month',
          grantsAccessPlanId: 'member_monthly',
          recurringCreditAmount: 30,
          price: { kind: 'unconfigured' },
        },
        {
          id: 'duplicate-product',
          name: 'Broken credits',
          kind: 'credit_pack',
          status: 'draft',
          purchaseEligibility: 'registered_only',
          creditAmount: 0,
          price: { kind: 'fixed', money: { amountMinor: -1, currency: 'cny' } },
        },
      ],
    };

    expect(validateProductCatalog(invalidCatalog).map(issue => issue.code)).toEqual(
      expect.arrayContaining([
        'duplicate_access_plan_id',
        'duplicate_product_id',
        'unknown_access_plan',
        'active_product_without_price',
        'invalid_money',
        'invalid_credit_amount',
      ]),
    );
  });
});

describe('billing state machines', () => {
  it('allows forward order, payment, and refund lifecycles plus idempotent self transitions', () => {
    expect(canTransitionOrder('draft', 'pending_payment')).toBe(true);
    expect(canTransitionOrder('fulfilled', 'partially_refunded')).toBe(true);
    expect(canTransitionOrder('paid', 'paid')).toBe(true);
    expect(canTransitionPayment('processing', 'succeeded')).toBe(true);
    expect(canTransitionPayment('partially_refunded', 'refunded')).toBe(true);
    expect(canTransitionRefund('failed', 'processing')).toBe(true);
    expect(canTransitionRefund('processing', 'succeeded')).toBe(true);
  });

  it('rejects backwards moves and transitions out of terminal states', () => {
    expect(canTransitionOrder('fulfilled', 'pending_payment')).toBe(false);
    expect(canTransitionPayment('failed', 'processing')).toBe(false);
    expect(canTransitionRefund('succeeded', 'processing')).toBe(false);

    expect(() => assertOrderTransition('refunded', 'paid')).toThrow(
      InvalidBillingTransitionError,
    );
    expect(() => assertOrderTransition('refunded', 'paid')).toThrow(
      'Invalid order transition: refunded -> paid',
    );
  });

  it('returns new versioned entities without mutating their inputs', () => {
    const order: Order = {
      id: 'order-1',
      subject: { kind: 'account', accountId: 'account-1' },
      status: 'pending_payment',
      lines: [],
      total: { amountMinor: 2900, currency: 'CNY' },
      createdAt: now,
      updatedAt: now,
      version: 1,
    };
    const payment: Payment = {
      id: 'payment-1',
      orderId: order.id,
      status: 'processing',
      amount: order.total,
      createdAt: now,
      updatedAt: now,
      version: 1,
    };
    const refund: Refund = {
      id: 'refund-1',
      orderId: order.id,
      paymentId: payment.id,
      status: 'requested',
      amount: order.total,
      reasonCode: 'customer_request',
      createdAt: now,
      updatedAt: now,
      version: 1,
    };

    const paidOrder = transitionOrder(order, 'paid', '2026-07-13T08:01:00.000Z');
    const succeededPayment = transitionPayment(
      payment,
      'succeeded',
      '2026-07-13T08:01:00.000Z',
    );
    const approvedRefund = transitionRefund(
      refund,
      'approved',
      '2026-07-13T08:02:00.000Z',
    );

    expect(order.status).toBe('pending_payment');
    expect(payment.status).toBe('processing');
    expect(refund.status).toBe('requested');
    expect(paidOrder).toMatchObject({ status: 'paid', version: 2 });
    expect(succeededPayment).toMatchObject({ status: 'succeeded', version: 2 });
    expect(approvedRefund).toMatchObject({ status: 'approved', version: 2 });
    expect(transitionOrder(paidOrder, 'paid', 'ignored')).toBe(paidOrder);
  });
});

describe('credit ledger', () => {
  it('grants, reserves, partially settles, and releases credits without changing prior ledgers', () => {
    const empty = createCreditLedger();
    const funded = grant(empty);
    const reserved = reserveCredits(funded, {
      entryId: 'entry-reserve-1',
      accountId: 'account-1',
      sourceKey: 'usage:reading-1:reserve',
      amount: 40,
      occurredAt: now,
    });
    const settled = settleCredits(reserved, {
      entryId: 'entry-settle-1',
      sourceKey: 'usage:reading-1:settle',
      reservationSourceKey: 'usage:reading-1:reserve',
      amount: 25,
      occurredAt: now,
    });
    const released = releaseCredits(settled, {
      entryId: 'entry-release-1',
      sourceKey: 'usage:reading-1:release',
      reservationSourceKey: 'usage:reading-1:reserve',
      amount: 15,
      occurredAt: now,
    });

    expect(getCreditBalance(empty, 'account-1')).toEqual({
      available: 0,
      reserved: 0,
      total: 0,
    });
    expect(getCreditBalance(funded, 'account-1')).toEqual({
      available: 100,
      reserved: 0,
      total: 100,
    });
    expect(getCreditBalance(reserved, 'account-1')).toEqual({
      available: 60,
      reserved: 40,
      total: 100,
    });
    expect(getCreditBalance(settled, 'account-1')).toEqual({
      available: 60,
      reserved: 15,
      total: 75,
    });
    expect(getCreditBalance(released, 'account-1')).toEqual({
      available: 75,
      reserved: 0,
      total: 75,
    });
    expect(Object.isFrozen(released.entries)).toBe(true);
    expect(released.entries.every(entry => Object.isFrozen(entry))).toBe(true);
  });

  it('treats a matching source key as an idempotent replay', () => {
    const funded = grant(createCreditLedger());
    const firstReservation = reserveCredits(funded, {
      entryId: 'entry-reserve-original',
      accountId: 'account-1',
      sourceKey: 'usage:reading-2:reserve',
      amount: 20,
      occurredAt: now,
    });
    const replayedReservation = reserveCredits(firstReservation, {
      entryId: 'entry-reserve-retry',
      accountId: 'account-1',
      sourceKey: 'usage:reading-2:reserve',
      amount: 20,
      occurredAt: '2026-07-13T08:01:00.000Z',
    });
    const settled = settleCredits(replayedReservation, {
      entryId: 'entry-settle-original',
      sourceKey: 'usage:reading-2:settle',
      reservationSourceKey: 'usage:reading-2:reserve',
      amount: 20,
      occurredAt: now,
    });
    const replayedSettlement = settleCredits(settled, {
      entryId: 'entry-settle-retry',
      sourceKey: 'usage:reading-2:settle',
      reservationSourceKey: 'usage:reading-2:reserve',
      amount: 20,
      occurredAt: '2026-07-13T08:02:00.000Z',
    });

    expect(replayedReservation).toBe(firstReservation);
    expect(replayedSettlement).toBe(settled);
    expect(settled.entries).toHaveLength(3);
  });

  it('rejects source key conflicts, insufficient balance, and over-resolution', () => {
    const funded = grant(createCreditLedger());

    expect(() =>
      grantCredits(funded, {
        entryId: 'entry-conflict',
        accountId: 'account-1',
        sourceKey: 'purchase:account-1:order-1',
        amount: 99,
        reason: 'purchase',
        occurredAt: now,
      }),
    ).toThrow(expect.objectContaining({ code: 'SOURCE_KEY_CONFLICT' }));

    expect(() =>
      reserveCredits(funded, {
        entryId: 'entry-too-large',
        accountId: 'account-1',
        sourceKey: 'usage:too-large:reserve',
        amount: 101,
        occurredAt: now,
      }),
    ).toThrow(expect.objectContaining({ code: 'INSUFFICIENT_AVAILABLE_CREDITS' }));

    const reserved = reserveCredits(funded, {
      entryId: 'entry-reserve-3',
      accountId: 'account-1',
      sourceKey: 'usage:reading-3:reserve',
      amount: 30,
      occurredAt: now,
    });
    expect(() =>
      settleCredits(reserved, {
        entryId: 'entry-over-settle',
        sourceKey: 'usage:reading-3:settle',
        reservationSourceKey: 'usage:reading-3:reserve',
        amount: 31,
        occurredAt: now,
      }),
    ).toThrow(expect.objectContaining({ code: 'RESERVATION_AMOUNT_EXCEEDED' }));
  });

  it('requires entry ids to remain unique across distinct business operations', () => {
    const funded = grant(createCreditLedger());

    expect(() =>
      reserveCredits(funded, {
        entryId: 'entry-grant-account-1',
        accountId: 'account-1',
        sourceKey: 'usage:unique-source:reserve',
        amount: 10,
        occurredAt: now,
      }),
    ).toThrow(expect.objectContaining({ code: 'ENTRY_ID_CONFLICT' }));
  });

  it('isolates account balances and rejects invalid or missing reservations', () => {
    const accountOne = grant(createCreditLedger(), 'account-1');
    const bothAccounts = grant(accountOne, 'account-2');
    const reserved = reserveCredits(bothAccounts, {
      entryId: 'entry-account-2-reserve',
      accountId: 'account-2',
      sourceKey: 'usage:account-2:reserve',
      amount: 70,
      occurredAt: now,
    });

    expect(getCreditBalance(reserved, 'account-1')).toEqual({
      available: 100,
      reserved: 0,
      total: 100,
    });
    expect(getCreditBalance(reserved, 'account-2')).toEqual({
      available: 30,
      reserved: 70,
      total: 100,
    });
    expect(() =>
      releaseCredits(reserved, {
        entryId: 'entry-missing-release',
        sourceKey: 'usage:missing:release',
        reservationSourceKey: 'usage:missing:reserve',
        amount: 1,
        occurredAt: now,
      }),
    ).toThrow(expect.objectContaining({ code: 'RESERVATION_NOT_FOUND' }));
    expect(() =>
      reserveCredits(reserved, {
        entryId: 'entry-invalid-amount',
        accountId: 'account-1',
        sourceKey: 'usage:invalid:reserve',
        amount: 0,
        occurredAt: now,
      }),
    ).toThrow(expect.objectContaining({ code: 'INVALID_AMOUNT' }));
  });
});

describe('provider-neutral payment contracts', () => {
  it('matches a partial refund to its own event kind, refund reference and amount', () => {
    const payment = {
      providerId: 'provider-a', merchantAccountId: 'merchant-a',
      orderId: 'order-1', paymentReference: 'payment-1',
      amount: { amountMinor: 1000, currency: 'CNY' },
      eventWindowStartsAt: '2026-07-13T07:00:00.000Z',
      eventWindowEndsAt: '2026-07-13T09:00:00.000Z',
    };
    const refund = {
      ...payment, kind: 'refund_status_changed' as const, refundReference: 'refund-1',
      amount: { amountMinor: 400, currency: 'CNY' },
    };
    const event = { ...refund, providerEventId: 'event-1' };
    const callback = {
      ...event, schemaVersion: 1, status: 'succeeded', occurredAt: now,
      idempotencyKey: buildPaymentCallbackIdempotencyKey(event), payloadDigest: 'a'.repeat(64),
    } as const;
    const verified = { callback, signature: { method: 'fixture', verifiedAt: now } };
    expect(validateVerifiedPaymentWebhook(verified, refund)).toEqual([]);
    const codes = (expected: ExpectedPaymentCallback) =>
      validateVerifiedPaymentWebhook(verified, expected).map(issue => issue.code);
    expect(codes({ ...refund, refundReference: 'refund-2' })).toContain('refund_reference_mismatch');
    const blank = { ...verified, callback: { ...callback, refundReference: ' ' } };
    expect(validateVerifiedPaymentWebhook(blank, { ...refund, refundReference: ' ' }))
      .toContainEqual(expect.objectContaining({ code: 'refund_reference_mismatch' }));
    expect(codes({ ...refund, amount: payment.amount })).toContain('amount_mismatch');
    expect(codes({ ...payment, amount: refund.amount })).toContain('event_kind_mismatch');
    const paymentEvent = { ...verified, callback: { ...callback, kind: 'payment_status_changed' as const } };
    expect(validateVerifiedPaymentWebhook(paymentEvent, { ...payment, amount: refund.amount })).toEqual([]);
    expect(validateVerifiedPaymentWebhook(paymentEvent, refund).map(issue => issue.code)).toContain('event_kind_mismatch');
  });

  it('builds stable callback and outbox idempotency keys', () => {
    expect(
      buildPaymentCallbackIdempotencyKey({
        providerId: 'provider:a',
        merchantAccountId: 'merchant-1',
        providerEventId: 'event/100',
      }),
    ).toBe('payment-callback:v1:provider%3Aa:merchant-1:event%2F100');

    expect(
      toOutboxMessage({
        id: 'event:order-paid:1',
        aggregateType: 'order',
        aggregateId: 'order-1',
        eventType: 'paid',
        occurredAt: now,
        payload: { orderId: 'order-1' },
      }),
    ).toEqual({
      id: 'event:order-paid:1',
      idempotencyKey: 'domain-event:v1:event%3Aorder-paid%3A1',
      topic: 'order.paid',
      aggregateType: 'order',
      aggregateId: 'order-1',
      eventType: 'paid',
      occurredAt: now,
      payload: { orderId: 'order-1' },
    });
  });

  it('rejects a verified callback that does not match the local payment facts', () => {
    const callback = {
      schemaVersion: 1 as const,
      kind: 'payment_status_changed' as const,
      providerId: 'provider-a',
      merchantAccountId: 'merchant-a',
      providerEventId: 'event-1',
      idempotencyKey: buildPaymentCallbackIdempotencyKey({
        providerId: 'provider-a',
        merchantAccountId: 'merchant-a',
        providerEventId: 'event-1',
      }),
      orderId: 'order-other',
      paymentReference: 'payment-a',
      occurredAt: now,
      payloadDigest: 'a'.repeat(64),
      status: 'succeeded' as const,
      amount: { amountMinor: 3000, currency: 'CNY' },
    };

    expect(validateVerifiedPaymentWebhook(
      {
        callback,
        signature: { method: 'rsa-sha256', keyId: 'key-1', verifiedAt: now },
      },
      {
        providerId: 'provider-a',
        merchantAccountId: 'merchant-a',
        orderId: 'order-1',
        paymentReference: 'payment-a',
        amount: { amountMinor: 2900, currency: 'CNY' },
        eventWindowStartsAt: '2026-07-13T07:00:00.000Z',
        eventWindowEndsAt: '2026-07-13T09:00:00.000Z',
      },
    ).map(issue => issue.code)).toEqual(
      expect.arrayContaining(['order_mismatch', 'amount_mismatch']),
    );
  });
});
