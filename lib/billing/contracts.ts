import type { Money, PaymentStatus, RefundStatus } from './domain';

interface PaymentCallbackBase {
  readonly schemaVersion: 1;
  readonly providerId: string;
  readonly merchantAccountId: string;
  readonly providerEventId: string;
  readonly idempotencyKey: string;
  readonly orderId: string;
  readonly occurredAt: string;
  readonly payloadDigest: string;
}

export interface PaymentStatusCallback extends PaymentCallbackBase {
  readonly kind: 'payment_status_changed';
  readonly paymentReference: string;
  readonly status: PaymentStatus;
  readonly amount: Money;
}

export interface RefundStatusCallback extends PaymentCallbackBase {
  readonly kind: 'refund_status_changed';
  readonly paymentReference: string;
  readonly refundReference: string;
  readonly status: RefundStatus;
  readonly amount: Money;
}

export type NormalizedPaymentCallback = PaymentStatusCallback | RefundStatusCallback;

export interface DomainEvent<TPayload = unknown> {
  readonly id: string;
  readonly aggregateType: 'order' | 'payment' | 'refund' | 'credit_account';
  readonly aggregateId: string;
  readonly eventType: string;
  readonly occurredAt: string;
  readonly payload: TPayload;
}

export interface OutboxMessage<TPayload = unknown> {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly topic: string;
  readonly aggregateType: DomainEvent['aggregateType'];
  readonly aggregateId: string;
  readonly eventType: string;
  readonly occurredAt: string;
  readonly payload: TPayload;
}

export function buildPaymentCallbackIdempotencyKey(input: {
  readonly providerId: string;
  readonly merchantAccountId: string;
  readonly providerEventId: string;
}): string {
  const parts = [input.providerId, input.merchantAccountId, input.providerEventId];
  if (parts.some(part => part.trim().length === 0)) {
    throw new Error('Payment callback idempotency key parts must not be empty.');
  }

  return `payment-callback:v1:${parts.map(encodeURIComponent).join(':')}`;
}

export function toOutboxMessage<TPayload>(
  event: DomainEvent<TPayload>,
): OutboxMessage<TPayload> {
  return Object.freeze({
    id: event.id,
    idempotencyKey: `domain-event:v1:${encodeURIComponent(event.id)}`,
    topic: `${event.aggregateType}.${event.eventType}`,
    aggregateType: event.aggregateType,
    aggregateId: event.aggregateId,
    eventType: event.eventType,
    occurredAt: event.occurredAt,
    payload: event.payload,
  });
}
