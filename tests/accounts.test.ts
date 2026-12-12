import { describe, expect, it } from 'vitest';
import {
  hasAdminCapability,
  isSessionActive,
  requiresSecondApproval,
  resolveAccountAccessPlanId,
} from '../lib/accounts';

const now = '2026-07-14T08:00:00.000Z';

describe('account access and administration policy', () => {
  it('falls back to free access and gives lifetime precedence over monthly grants', () => {
    expect(resolveAccountAccessPlanId([], now)).toBe('registered_free');
    expect(resolveAccountAccessPlanId([
      {
        accessPlanId: 'member_monthly',
        startsAt: '2026-07-01T00:00:00.000Z',
        endsAt: '2026-08-01T00:00:00.000Z',
      },
      {
        accessPlanId: 'member_lifetime',
        startsAt: '2026-07-10T00:00:00.000Z',
      },
    ], now)).toBe('member_lifetime');
  });

  it('ignores expired and revoked grants', () => {
    expect(resolveAccountAccessPlanId([
      {
        accessPlanId: 'member_monthly',
        startsAt: '2026-06-01T00:00:00.000Z',
        endsAt: '2026-07-01T00:00:00.000Z',
      },
      {
        accessPlanId: 'member_lifetime',
        startsAt: '2026-01-01T00:00:00.000Z',
        revokedAt: '2026-07-01T00:00:00.000Z',
      },
    ], now)).toBe('registered_free');
  });

  it('requires a monthly end and treats the period as [start, end)', () => {
    const monthly = { accessPlanId: 'member_monthly', startsAt: now } as const;
    const endsAt = '2026-08-14T08:00:00.000Z';
    for (const invalidEnd of [undefined, '', 'invalid', now]) {
      expect(resolveAccountAccessPlanId([{ ...monthly, endsAt: invalidEnd }], now)).toBe('registered_free');
    }
    expect(resolveAccountAccessPlanId([{ ...monthly, endsAt }], now)).toBe('member_monthly');
    expect(resolveAccountAccessPlanId([{ ...monthly, endsAt }], endsAt)).toBe('registered_free');
    expect(resolveAccountAccessPlanId([{ accessPlanId: 'member_lifetime', startsAt: now }], now)).toBe('member_lifetime');
  });

  it('requires live sessions and separates administrative duties', () => {
    expect(isSessionActive({
      id: 'session-1',
      accountId: 'account-1',
      expiresAt: '2026-07-15T08:00:00.000Z',
    }, now)).toBe(true);
    expect(isSessionActive({
      id: 'session-2',
      accountId: 'account-1',
      expiresAt: '2026-07-15T08:00:00.000Z',
      revokedAt: '2026-07-14T07:00:00.000Z',
    }, now)).toBe(false);
    expect(hasAdminCapability(['support'], 'orders.read')).toBe(true);
    expect(hasAdminCapability(['support'], 'refunds.review')).toBe(false);
    expect(hasAdminCapability(['finance'], 'refunds.review')).toBe(true);
    expect(requiresSecondApproval('catalog.activate')).toBe(true);
  });
});
