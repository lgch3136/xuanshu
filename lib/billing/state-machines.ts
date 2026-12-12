import type {
  Order,
  OrderStatus,
  Payment,
  PaymentStatus,
  Refund,
  RefundStatus,
} from './domain';

type StateMachineName = 'order' | 'payment' | 'refund';

export class InvalidBillingTransitionError extends Error {
  readonly code = 'INVALID_BILLING_TRANSITION';

  constructor(
    readonly machine: StateMachineName,
    readonly from: string,
    readonly to: string,
  ) {
    super(`Invalid ${machine} transition: ${from} -> ${to}`);
    this.name = 'InvalidBillingTransitionError';
  }
}

const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  draft: ['pending_payment', 'cancelled'],
  pending_payment: ['paid', 'cancelled', 'expired'],
  paid: ['fulfilled', 'partially_refunded', 'refunded'],
  fulfilled: ['partially_refunded', 'refunded'],
  cancelled: [],
  expired: [],
  partially_refunded: ['refunded'],
  refunded: [],
};

const PAYMENT_TRANSITIONS: Readonly<Record<PaymentStatus, readonly PaymentStatus[]>> = {
  created: ['processing', 'cancelled'],
  processing: ['succeeded', 'failed', 'cancelled'],
  succeeded: ['partially_refunded', 'refunded'],
  failed: [],
  cancelled: [],
  partially_refunded: ['refunded'],
  refunded: [],
};

const REFUND_TRANSITIONS: Readonly<Record<RefundStatus, readonly RefundStatus[]>> = {
  requested: ['approved', 'rejected', 'cancelled'],
  approved: ['processing', 'cancelled'],
  processing: ['succeeded', 'failed'],
  succeeded: [],
  failed: ['processing', 'cancelled'],
  rejected: [],
  cancelled: [],
};

function canTransition<TState extends string>(
  graph: Readonly<Record<TState, readonly TState[]>>,
  from: TState,
  to: TState,
): boolean {
  return from === to || graph[from].includes(to);
}

function assertTransition<TState extends string>(
  machine: StateMachineName,
  graph: Readonly<Record<TState, readonly TState[]>>,
  from: TState,
  to: TState,
): void {
  if (!canTransition(graph, from, to)) {
    throw new InvalidBillingTransitionError(machine, from, to);
  }
}

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return canTransition(ORDER_TRANSITIONS, from, to);
}

export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus): boolean {
  return canTransition(PAYMENT_TRANSITIONS, from, to);
}

export function canTransitionRefund(from: RefundStatus, to: RefundStatus): boolean {
  return canTransition(REFUND_TRANSITIONS, from, to);
}

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  assertTransition('order', ORDER_TRANSITIONS, from, to);
}

export function assertPaymentTransition(from: PaymentStatus, to: PaymentStatus): void {
  assertTransition('payment', PAYMENT_TRANSITIONS, from, to);
}

export function assertRefundTransition(from: RefundStatus, to: RefundStatus): void {
  assertTransition('refund', REFUND_TRANSITIONS, from, to);
}

export function transitionOrder(order: Order, to: OrderStatus, updatedAt: string): Order {
  assertOrderTransition(order.status, to);
  if (order.status === to) return order;

  return Object.freeze({
    ...order,
    status: to,
    updatedAt,
    version: order.version + 1,
  });
}

export function transitionPayment(
  payment: Payment,
  to: PaymentStatus,
  updatedAt: string,
): Payment {
  assertPaymentTransition(payment.status, to);
  if (payment.status === to) return payment;

  return Object.freeze({
    ...payment,
    status: to,
    updatedAt,
    version: payment.version + 1,
  });
}

export function transitionRefund(refund: Refund, to: RefundStatus, updatedAt: string): Refund {
  assertRefundTransition(refund.status, to);
  if (refund.status === to) return refund;

  return Object.freeze({
    ...refund,
    status: to,
    updatedAt,
    version: refund.version + 1,
  });
}
