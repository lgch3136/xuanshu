export type CreditGrantReason =
  | 'purchase'
  | 'subscription'
  | 'promotion'
  | 'refund'
  | 'manual_adjustment';

export type CreditLedgerEntryKind = 'grant' | 'reserve' | 'settle' | 'release';

export interface CreditLedgerEntry {
  readonly id: string;
  readonly accountId: string;
  readonly sourceKey: string;
  readonly kind: CreditLedgerEntryKind;
  readonly amount: number;
  readonly availableDelta: number;
  readonly reservedDelta: number;
  readonly occurredAt: string;
  readonly grantReason?: CreditGrantReason;
  readonly reservationSourceKey?: string;
}

export interface CreditLedger {
  readonly entries: readonly CreditLedgerEntry[];
}

export interface CreditBalance {
  readonly available: number;
  readonly reserved: number;
  readonly total: number;
}

interface CreditCommandBase {
  readonly entryId: string;
  readonly sourceKey: string;
  readonly amount: number;
  readonly occurredAt: string;
}

export interface GrantCreditsCommand extends CreditCommandBase {
  readonly accountId: string;
  readonly reason: CreditGrantReason;
}

export interface ReserveCreditsCommand extends CreditCommandBase {
  readonly accountId: string;
}

export interface ResolveReservationCommand extends CreditCommandBase {
  readonly reservationSourceKey: string;
}

export type CreditLedgerErrorCode =
  | 'INVALID_IDENTIFIER'
  | 'INVALID_AMOUNT'
  | 'ENTRY_ID_CONFLICT'
  | 'SOURCE_KEY_CONFLICT'
  | 'INSUFFICIENT_AVAILABLE_CREDITS'
  | 'RESERVATION_NOT_FOUND'
  | 'RESERVATION_AMOUNT_EXCEEDED';

export class CreditLedgerError extends Error {
  constructor(
    readonly code: CreditLedgerErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CreditLedgerError';
  }
}

export function createCreditLedger(): CreditLedger {
  return Object.freeze({ entries: Object.freeze([]) });
}

export function getCreditBalance(
  ledger: CreditLedger,
  accountId: string,
): CreditBalance {
  const balance = ledger.entries.reduce(
    (current, entry) => {
      if (entry.accountId === accountId) {
        current.available += entry.availableDelta;
        current.reserved += entry.reservedDelta;
      }
      return current;
    },
    { available: 0, reserved: 0 },
  );

  return Object.freeze({
    available: balance.available,
    reserved: balance.reserved,
    total: balance.available + balance.reserved,
  });
}

export function grantCredits(
  ledger: CreditLedger,
  command: GrantCreditsCommand,
): CreditLedger {
  validateBaseCommand(command);
  assertIdentifier(command.accountId, 'accountId');

  const replay = findReplay(ledger, {
    kind: 'grant',
    sourceKey: command.sourceKey,
    accountId: command.accountId,
    amount: command.amount,
    grantReason: command.reason,
  });
  if (replay) return ledger;

  return appendEntry(ledger, {
    id: command.entryId,
    accountId: command.accountId,
    sourceKey: command.sourceKey,
    kind: 'grant',
    amount: command.amount,
    availableDelta: command.amount,
    reservedDelta: 0,
    occurredAt: command.occurredAt,
    grantReason: command.reason,
  });
}

export function reserveCredits(
  ledger: CreditLedger,
  command: ReserveCreditsCommand,
): CreditLedger {
  validateBaseCommand(command);
  assertIdentifier(command.accountId, 'accountId');

  const replay = findReplay(ledger, {
    kind: 'reserve',
    sourceKey: command.sourceKey,
    accountId: command.accountId,
    amount: command.amount,
  });
  if (replay) return ledger;

  const balance = getCreditBalance(ledger, command.accountId);
  if (balance.available < command.amount) {
    throw new CreditLedgerError(
      'INSUFFICIENT_AVAILABLE_CREDITS',
      `Cannot reserve ${command.amount}; only ${balance.available} credits are available.`,
    );
  }

  return appendEntry(ledger, {
    id: command.entryId,
    accountId: command.accountId,
    sourceKey: command.sourceKey,
    kind: 'reserve',
    amount: command.amount,
    availableDelta: -command.amount,
    reservedDelta: command.amount,
    occurredAt: command.occurredAt,
  });
}

export function settleCredits(
  ledger: CreditLedger,
  command: ResolveReservationCommand,
): CreditLedger {
  return resolveReservation(ledger, command, 'settle');
}

export function releaseCredits(
  ledger: CreditLedger,
  command: ResolveReservationCommand,
): CreditLedger {
  return resolveReservation(ledger, command, 'release');
}

interface ReplayExpectation {
  readonly kind: CreditLedgerEntryKind;
  readonly sourceKey: string;
  readonly amount: number;
  readonly accountId?: string;
  readonly grantReason?: CreditGrantReason;
  readonly reservationSourceKey?: string;
}

function findReplay(
  ledger: CreditLedger,
  expected: ReplayExpectation,
): CreditLedgerEntry | undefined {
  const existing = ledger.entries.find(entry => entry.sourceKey === expected.sourceKey);
  if (!existing) return undefined;

  const matches =
    existing.kind === expected.kind &&
    existing.amount === expected.amount &&
    (expected.accountId === undefined || existing.accountId === expected.accountId) &&
    existing.grantReason === expected.grantReason &&
    existing.reservationSourceKey === expected.reservationSourceKey;

  if (!matches) {
    throw new CreditLedgerError(
      'SOURCE_KEY_CONFLICT',
      `Source key ${expected.sourceKey} was already used by a different ledger operation.`,
    );
  }

  return existing;
}

function resolveReservation(
  ledger: CreditLedger,
  command: ResolveReservationCommand,
  kind: 'settle' | 'release',
): CreditLedger {
  validateBaseCommand(command);
  assertIdentifier(command.reservationSourceKey, 'reservationSourceKey');

  const replay = findReplay(ledger, {
    kind,
    sourceKey: command.sourceKey,
    amount: command.amount,
    reservationSourceKey: command.reservationSourceKey,
  });
  if (replay) return ledger;

  const reservation = ledger.entries.find(
    entry =>
      entry.sourceKey === command.reservationSourceKey && entry.kind === 'reserve',
  );
  if (!reservation) {
    throw new CreditLedgerError(
      'RESERVATION_NOT_FOUND',
      `Reservation ${command.reservationSourceKey} does not exist.`,
    );
  }

  const resolvedAmount = ledger.entries.reduce((sum, entry) => {
    if (
      entry.reservationSourceKey === command.reservationSourceKey &&
      (entry.kind === 'settle' || entry.kind === 'release')
    ) {
      return sum + entry.amount;
    }
    return sum;
  }, 0);
  const remaining = reservation.amount - resolvedAmount;

  if (command.amount > remaining) {
    throw new CreditLedgerError(
      'RESERVATION_AMOUNT_EXCEEDED',
      `Cannot ${kind} ${command.amount}; reservation has ${remaining} credits remaining.`,
    );
  }

  return appendEntry(ledger, {
    id: command.entryId,
    accountId: reservation.accountId,
    sourceKey: command.sourceKey,
    kind,
    amount: command.amount,
    availableDelta: kind === 'release' ? command.amount : 0,
    reservedDelta: -command.amount,
    occurredAt: command.occurredAt,
    reservationSourceKey: command.reservationSourceKey,
  });
}

function appendEntry(
  ledger: CreditLedger,
  entry: CreditLedgerEntry,
): CreditLedger {
  if (ledger.entries.some(existing => existing.id === entry.id)) {
    throw new CreditLedgerError(
      'ENTRY_ID_CONFLICT',
      `Ledger entry id ${entry.id} already exists.`,
    );
  }

  const frozenEntry = Object.freeze({ ...entry });
  return Object.freeze({
    entries: Object.freeze([...ledger.entries, frozenEntry]),
  });
}

function validateBaseCommand(command: CreditCommandBase): void {
  assertIdentifier(command.entryId, 'entryId');
  assertIdentifier(command.sourceKey, 'sourceKey');
  assertIdentifier(command.occurredAt, 'occurredAt');
  if (!Number.isSafeInteger(command.amount) || command.amount <= 0) {
    throw new CreditLedgerError(
      'INVALID_AMOUNT',
      'Credit amount must be a positive safe integer.',
    );
  }
}

function assertIdentifier(value: string, field: string): void {
  if (value.trim().length === 0) {
    throw new CreditLedgerError('INVALID_IDENTIFIER', `${field} must not be empty.`);
  }
}
