import type { Money } from './domain';

export type AccessPlanId =
  | 'guest'
  | 'registered_free'
  | 'member_monthly'
  | 'member_lifetime';

export type EntitlementId =
  | 'chart.create'
  | 'chart.cloud_save'
  | 'library.read'
  | 'reading.local'
  | 'reading.ai'
  | 'report.export'
  | 'workspace.client_records';

export type PlanLimit = number | 'unlimited';

export interface AccessPlanDefinition {
  readonly id: AccessPlanId;
  readonly name: string;
  readonly audience: 'anonymous' | 'registered';
  readonly entitlements: readonly EntitlementId[];
  readonly limits: {
    readonly savedCharts: PlanLimit;
    readonly signupAiCredits: number;
    readonly monthlyAiCredits: number;
    readonly monthlyReportExports: PlanLimit;
  };
}

export type CatalogProductStatus = 'draft' | 'active' | 'retired';

export type CatalogPrice =
  | { readonly kind: 'unconfigured' }
  | { readonly kind: 'fixed'; readonly money: Money };

function isValidPrice({ amountMinor, currency }: Money): boolean {
  return Number.isSafeInteger(amountMinor) && amountMinor > 0 && /^[A-Z]{3}$/.test(currency);
}

export function formatCatalogPrice(price: CatalogPrice): string {
  if (price.kind === 'unconfigured') return '待定价';
  if (!isValidPrice(price.money)) return '价格待核对';

  const { amountMinor, currency } = price.money;
  const digits = new Intl.NumberFormat('zh-CN', { style: 'currency', currency })
    .resolvedOptions().maximumFractionDigits ?? 2;
  // Insert the decimal point without rounding large minor-unit integers.
  const raw = String(amountMinor).padStart(digits + 1, '0');
  const amount = digits ? `${raw.slice(0, -digits)}.${raw.slice(-digits)}` : raw;
  return `${amount} ${currency}`;
}

interface CatalogProductBase {
  readonly id: string;
  readonly name: string;
  readonly status: CatalogProductStatus;
  readonly price: CatalogPrice;
  readonly purchaseEligibility: 'registered_only';
}

export interface SubscriptionProduct extends CatalogProductBase {
  readonly kind: 'subscription';
  readonly billingPeriod: 'month';
  readonly grantsAccessPlanId: 'member_monthly';
  readonly recurringCreditAmount: number;
}

export interface LifetimeAccessProduct extends CatalogProductBase {
  readonly kind: 'lifetime_access';
  readonly grantsAccessPlanId: 'member_lifetime';
  readonly bonusCreditAmount: number;
}

export interface CreditPackProduct extends CatalogProductBase {
  readonly kind: 'credit_pack';
  readonly creditAmount: number;
}

export type CatalogProduct = SubscriptionProduct | LifetimeAccessProduct | CreditPackProduct;

export interface ProductCatalog {
  readonly version: string;
  readonly accessPlans: readonly AccessPlanDefinition[];
  readonly products: readonly CatalogProduct[];
}

export type CatalogValidationIssueCode =
  | 'duplicate_access_plan_id'
  | 'duplicate_product_id'
  | 'unknown_access_plan'
  | 'active_product_without_price'
  | 'invalid_money'
  | 'invalid_credit_amount';

export interface CatalogValidationIssue {
  readonly code: CatalogValidationIssueCode;
  readonly path: string;
  readonly message: string;
}

function entitlementSet(...entitlements: EntitlementId[]): readonly EntitlementId[] {
  return Object.freeze(entitlements);
}

function limits(input: AccessPlanDefinition['limits']): AccessPlanDefinition['limits'] {
  return Object.freeze(input);
}

const guestPlan: AccessPlanDefinition = Object.freeze({
  id: 'guest',
  name: '游客免费',
  audience: 'anonymous',
  entitlements: entitlementSet('chart.create', 'library.read', 'reading.local'),
  limits: limits({
    savedCharts: 0,
    signupAiCredits: 0,
    monthlyAiCredits: 0,
    monthlyReportExports: 0,
  }),
});

const registeredFreePlan: AccessPlanDefinition = Object.freeze({
  id: 'registered_free',
  name: '注册免费',
  audience: 'registered',
  entitlements: entitlementSet(
    'chart.create',
    'library.read',
    'reading.local',
    'chart.cloud_save',
    'reading.ai',
  ),
  limits: limits({
    savedCharts: 10,
    signupAiCredits: 3,
    monthlyAiCredits: 0,
    monthlyReportExports: 0,
  }),
});

const memberMonthlyPlan: AccessPlanDefinition = Object.freeze({
  id: 'member_monthly',
  name: '月度会员',
  audience: 'registered',
  entitlements: entitlementSet(
    'chart.create',
    'library.read',
    'reading.local',
    'chart.cloud_save',
    'reading.ai',
    'report.export',
    'workspace.client_records',
  ),
  limits: limits({
    savedCharts: 200,
    signupAiCredits: 0,
    monthlyAiCredits: 30,
    monthlyReportExports: 20,
  }),
});

const memberLifetimePlan: AccessPlanDefinition = Object.freeze({
  id: 'member_lifetime',
  name: '终身会员',
  audience: 'registered',
  entitlements: entitlementSet(
    'chart.create',
    'library.read',
    'reading.local',
    'chart.cloud_save',
    'reading.ai',
    'report.export',
    'workspace.client_records',
  ),
  limits: limits({
    savedCharts: 'unlimited',
    signupAiCredits: 0,
    monthlyAiCredits: 0,
    monthlyReportExports: 'unlimited',
  }),
});

export const DEFAULT_PRODUCT_CATALOG: ProductCatalog = Object.freeze({
  version: 'commerce-preview-2',
  accessPlans: Object.freeze([
    guestPlan,
    registeredFreePlan,
    memberMonthlyPlan,
    memberLifetimePlan,
  ]),
  products: Object.freeze([
    Object.freeze({
      id: 'single-ai-reading',
      name: '单次 AI 解读',
      kind: 'credit_pack',
      status: 'draft',
      purchaseEligibility: 'registered_only',
      creditAmount: 1,
      price: Object.freeze({ kind: 'unconfigured' }),
    }),
    Object.freeze({
      id: 'member-monthly',
      name: '月度会员',
      kind: 'subscription',
      status: 'draft',
      purchaseEligibility: 'registered_only',
      billingPeriod: 'month',
      grantsAccessPlanId: 'member_monthly',
      recurringCreditAmount: 30,
      price: Object.freeze({ kind: 'unconfigured' }),
    }),
    Object.freeze({
      id: 'member-lifetime',
      name: '终身会员',
      kind: 'lifetime_access',
      status: 'draft',
      purchaseEligibility: 'registered_only',
      grantsAccessPlanId: 'member_lifetime',
      bonusCreditAmount: 30,
      price: Object.freeze({ kind: 'unconfigured' }),
    }),
  ]),
});

export function getAccessPlan(
  catalog: ProductCatalog,
  planId: AccessPlanId,
): AccessPlanDefinition | undefined {
  return catalog.accessPlans.find(plan => plan.id === planId);
}

export function hasEntitlement(
  plan: AccessPlanDefinition,
  entitlement: EntitlementId,
): boolean {
  return plan.entitlements.includes(entitlement);
}

export function validateProductCatalog(
  catalog: ProductCatalog,
): readonly CatalogValidationIssue[] {
  const issues: CatalogValidationIssue[] = [];
  const planIds = new Set<string>();
  const productIds = new Set<string>();

  catalog.accessPlans.forEach((plan, index) => {
    if (planIds.has(plan.id)) {
      issues.push({
        code: 'duplicate_access_plan_id',
        path: `accessPlans[${index}].id`,
        message: `Duplicate access plan id: ${plan.id}`,
      });
    }
    planIds.add(plan.id);
  });

  catalog.products.forEach((product, index) => {
    const path = `products[${index}]`;

    if (productIds.has(product.id)) {
      issues.push({
        code: 'duplicate_product_id',
        path: `${path}.id`,
        message: `Duplicate product id: ${product.id}`,
      });
    }
    productIds.add(product.id);

    if (
      (product.kind === 'subscription' || product.kind === 'lifetime_access') &&
      !planIds.has(product.grantsAccessPlanId)
    ) {
      issues.push({
        code: 'unknown_access_plan',
        path: `${path}.grantsAccessPlanId`,
        message: `Unknown access plan: ${product.grantsAccessPlanId}`,
      });
    }

    if (product.status === 'active' && product.price.kind === 'unconfigured') {
      issues.push({
        code: 'active_product_without_price',
        path: `${path}.price`,
        message: 'An active product must have a fixed price.',
      });
    }

    if (product.price.kind === 'fixed' && !isValidPrice(product.price.money)) {
      issues.push({
        code: 'invalid_money',
        path: `${path}.price.money`,
        message: 'Money requires a positive integer minor amount and ISO-like currency code.',
      });
    }

    const creditAmount = product.kind === 'credit_pack'
      ? product.creditAmount
      : product.kind === 'subscription'
      ? product.recurringCreditAmount
      : product.bonusCreditAmount;
    if (!Number.isSafeInteger(creditAmount) || creditAmount < 0 || (product.kind === 'credit_pack' && creditAmount === 0)) {
      issues.push({
        code: 'invalid_credit_amount',
        path: `${path}.${product.kind === 'credit_pack' ? 'creditAmount' : product.kind === 'subscription' ? 'recurringCreditAmount' : 'bonusCreditAmount'}`,
        message: 'Included credits must be a non-negative integer; credit packs must be positive.',
      });
    }
  });

  return Object.freeze(issues.map(issue => Object.freeze(issue)));
}
