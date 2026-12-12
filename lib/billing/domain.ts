export type OrderStatus =
  | 'draft'
  | 'pending_payment'
  | 'paid'
  | 'fulfilled'
  | 'cancelled'
  | 'expired'
  | 'partially_refunded'
  | 'refunded';

export type PaymentStatus =
  | 'created'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'partially_refunded'
  | 'refunded';

export type RefundStatus =
  | 'requested'
  | 'approved'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'rejected'
  | 'cancelled';

export interface Money {
  readonly amountMinor: number;
  readonly currency: string;
}

export type BillingSubject =
  | {
      readonly kind: 'guest';
      readonly anonymousId: string;
    }
  | {
      readonly kind: 'account';
      readonly accountId: string;
    };

export interface OrderLine {
  readonly productId: string;
  readonly productName: string;
  readonly quantity: number;
  readonly unitPrice: Money;
  readonly lineTotal: Money;
}

export interface Order {
  readonly id: string;
  readonly subject: BillingSubject;
  readonly status: OrderStatus;
  readonly lines: readonly OrderLine[];
  readonly total: Money;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

export interface Payment {
  readonly id: string;
  readonly orderId: string;
  readonly status: PaymentStatus;
  readonly amount: Money;
  readonly externalReference?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

export interface Refund {
  readonly id: string;
  readonly orderId: string;
  readonly paymentId: string;
  readonly status: RefundStatus;
  readonly amount: Money;
  readonly reasonCode: string;
  readonly externalReference?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}
