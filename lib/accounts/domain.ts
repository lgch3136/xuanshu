import type { AccessPlanId } from '@/lib/billing';

export type AccountStatus = 'active' | 'suspended' | 'pending_deletion' | 'deleted';
export type AccountRole = 'customer' | 'support' | 'finance' | 'operator' | 'security_admin';

export interface AccountProfile {
  readonly id: string;
  readonly status: AccountStatus;
  readonly displayName?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AccountSession {
  readonly id: string;
  readonly accountId: string;
  readonly expiresAt: string;
  readonly revokedAt?: string;
}

export interface AccountAccessGrant {
  readonly accessPlanId: Exclude<AccessPlanId, 'guest' | 'registered_free'>;
  readonly startsAt: string;
  readonly endsAt?: string;
  readonly revokedAt?: string;
}

export type AdminCapability =
  | 'orders.read'
  | 'refunds.review'
  | 'catalog.draft_write'
  | 'roles.manage'
  | 'audit.read';

const ROLE_CAPABILITIES: Readonly<Record<AccountRole, readonly AdminCapability[]>> = {
  customer: [],
  support: ['orders.read'],
  finance: ['orders.read', 'refunds.review', 'audit.read'],
  operator: ['orders.read', 'catalog.draft_write'],
  security_admin: ['roles.manage', 'audit.read'],
};

export function isSessionActive(session: AccountSession, now: string): boolean {
  const nowTime = Date.parse(now);
  const expiresAt = Date.parse(session.expiresAt);
  return !session.revokedAt && Number.isFinite(nowTime) && Number.isFinite(expiresAt) && nowTime < expiresAt;
}

export function resolveAccountAccessPlanId(
  grants: readonly AccountAccessGrant[],
  now: string,
): Exclude<AccessPlanId, 'guest'> {
  const nowTime = Date.parse(now);
  const activePlanIds = grants
    .filter(grant => {
      const startsAt = Date.parse(grant.startsAt);
      const endsAt = grant.accessPlanId === 'member_lifetime' && grant.endsAt == null
        ? Number.POSITIVE_INFINITY
        : Date.parse(grant.endsAt ?? '');
      return !grant.revokedAt && Number.isFinite(nowTime) && startsAt <= nowTime && nowTime < endsAt;
    })
    .map(grant => grant.accessPlanId);

  if (activePlanIds.includes('member_lifetime')) return 'member_lifetime';
  if (activePlanIds.includes('member_monthly')) return 'member_monthly';
  return 'registered_free';
}

export function hasAdminCapability(
  roles: readonly AccountRole[],
  capability: AdminCapability,
): boolean {
  return roles.some(role => ROLE_CAPABILITIES[role].includes(capability));
}

export function requiresSecondApproval(action: 'refund.approve' | 'catalog.activate' | 'credits.adjust'): true {
  void action;
  return true;
}
